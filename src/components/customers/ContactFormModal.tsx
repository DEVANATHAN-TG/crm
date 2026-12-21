'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { Contact } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import {
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { companiesApi, mapCompanyDto } from '@/lib/api/companies';
import { contactsApi, mapContactDto } from '@/lib/api/contacts';
import { ApiError } from '@/lib/api/client';
import { Button, Input, Select } from '@/components/ui';

interface ContactFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialContact?: Contact | null;
  fixedCompanyId?: string;
  expectedVersion?: number;
  onSaved?: (contact: Contact) => void;
}

function extractFieldErrors(details: unknown): Record<string, string> {
  const map: Record<string, string> = {};
  if (!Array.isArray(details)) return map;
  for (const issue of details) {
    if (
      typeof issue === 'object' &&
      issue !== null &&
      'path' in issue &&
      'message' in issue &&
      Array.isArray((issue as { path: unknown }).path) &&
      typeof (issue as { message: unknown }).message === 'string'
    ) {
      const pathArr = (issue as { path: unknown[] }).path;
      const key = typeof pathArr[0] === 'string' ? pathArr[0] : '';
      if (key && !map[key]) {
        map[key] = (issue as { message: string }).message;
      }
    }
  }
  return map;
}

export function ContactFormModal({
  isOpen,
  onClose,
  initialContact,
  fixedCompanyId,
  expectedVersion = 0,
  onSaved,
}: ContactFormModalProps) {
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const { employees: assignableEmployees } = useEmployeeOptions();
  const canAssign = hasAction(permissions, 'Customers', 'Assign');

  const [fullName, setFullName] = useState(initialContact?.fullName ?? '');
  const [email, setEmail] = useState(initialContact?.email ?? '');
  const [phone, setPhone] = useState(initialContact?.phone ?? '');
  const [companyId, setCompanyId] = useState(
    fixedCompanyId ?? initialContact?.companyId ?? ''
  );
  const [companySearch, setCompanySearch] = useState('');
  const [companyOptions, setCompanyOptions] = useState<
    Array<{ id: string; companyName: string }>
  >([]);
  const [assignedEmployeeId, setAssignedEmployeeId] = useState(
    initialContact?.assignedEmployeeId ?? (canAssign ? currentUser.id : '')
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen || fixedCompanyId) return;
    let active = true;

    const timer = setTimeout(() => {
      companiesApi
        .listCompanies({
          search: companySearch.trim() || undefined,
          isArchived: false,
          limit: 20,
        })
        .then(({ items }) => {
          if (!active) return;
          const mapped = items.map((c) => ({
            id: mapCompanyDto(c).company.id,
            companyName: c.companyName,
          }));
          setCompanyOptions(mapped);
          if (!companyId && mapped.length > 0) {
            setCompanyId(mapped[0].id);
          }
        })
        .catch(() => {
          if (active) setCompanyOptions([]);
        });
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isOpen, fixedCompanyId, companySearch, companyId]);

  if (!isOpen) return null;

  const isEditing = Boolean(initialContact);

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const localErrors: Record<string, string> = {};
    if (!fullName.trim()) localErrors.fullName = 'Full name is required.';
    if (!email.trim()) localErrors.email = 'Email is required.';
    if (!phone.trim()) localErrors.phone = 'Phone number is required.';
    if (!companyId) localErrors.companyId = 'Company is required.';
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const dto =
        isEditing && initialContact
          ? await contactsApi.updateContact(initialContact.id, {
              fullName: fullName.trim(),
              email: email.trim().toLowerCase(),
              phone: phone.trim(),
              companyId,
              ...(canAssign
                ? { assignedEmployeeId: assignedEmployeeId || null }
                : {}),
              expectedVersion,
            })
          : await contactsApi.createContact({
              fullName: fullName.trim(),
              email: email.trim().toLowerCase(),
              phone: phone.trim(),
              companyId,
              ...(canAssign && assignedEmployeeId
                ? { assignedEmployeeId }
                : {}),
            });

      onSaved?.(mapContactDto(dto).contact);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 400 && err.details) {
          const parsed = extractFieldErrors(err.details);
          if (Object.keys(parsed).length > 0) setFieldErrors(parsed);
          else setFormError(err.message);
        } else if (err.status === 409 && err.code === 'VERSION_CONFLICT') {
          setFormError(
            'This record was changed by someone else. Reload and try again.'
          );
        } else if (err.status === 409 && err.message.toLowerCase().includes('email')) {
          setFieldErrors({ email: err.message });
        } else {
          setFormError(err.message);
        }
      } else {
        setFormError('Failed to save contact.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--backdrop)] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Edit Contact' : 'Add Contact'}
    >
      <div className="w-full max-w-lg rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-popover)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              {isEditing ? 'Edit Contact' : 'Add Contact'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {workspace.companyName} · Contact directory
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-3 py-2 text-xs text-[var(--status-lost)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Full Name"
              required
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                clearFieldError('fullName');
              }}
              error={fieldErrors.fullName}
              placeholder="e.g., Priya Nair"
            />
            <Input
              label="Email"
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearFieldError('email');
              }}
              error={fieldErrors.email}
              placeholder="priya@company.com"
            />
            <div className="sm:col-span-2">
              <Input
                label="Phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  clearFieldError('phone');
                }}
                error={fieldErrors.phone}
                placeholder="+91 98765 43210"
              />
            </div>
          </div>

          {!fixedCompanyId && (
            <div className="space-y-2.5">
              <Input
                label="Search Company"
                value={companySearch}
                onChange={(e) => setCompanySearch(e.target.value)}
                placeholder="Type to search companies..."
              />
              <Select
                label="Company"
                required
                value={companyId}
                onChange={(e) => {
                  setCompanyId(e.target.value);
                  clearFieldError('companyId');
                }}
                error={fieldErrors.companyId}
              >
                <option value="">Select company...</option>
                {companyOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName}
                  </option>
                ))}
              </Select>
            </div>
          )}

          {canAssign && (
            <Select
              label="Assigned Owner"
              value={assignedEmployeeId}
              onChange={(e) => setAssignedEmployeeId(e.target.value)}
            >
              <option value="">Unassigned</option>
              {assignableEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName}
                </option>
              ))}
            </Select>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting
                ? 'Saving...'
                : isEditing
                  ? 'Save Changes'
                  : 'Add Contact'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
