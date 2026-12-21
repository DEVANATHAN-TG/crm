'use client';

import React, { useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { Company } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import {
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { companiesApi, mapCompanyDto } from '@/lib/api/companies';
import { ApiError } from '@/lib/api/client';
import { Button, Input, Select } from '@/components/ui';

interface CompanyFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCompany?: Company | null;
  expectedVersion?: number;
  onSaved?: (company: Company) => void;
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

export function CompanyFormModal({
  isOpen,
  onClose,
  initialCompany,
  expectedVersion = 0,
  onSaved,
}: CompanyFormModalProps) {
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const { employees: assignableEmployees } = useEmployeeOptions();
  const canAssign = hasAction(permissions, 'Customers', 'Assign');

  const [companyName, setCompanyName] = useState(
    initialCompany?.companyName ?? ''
  );
  const [industry, setIndustry] = useState(initialCompany?.industry ?? '');
  const [website, setWebsite] = useState(initialCompany?.website ?? '');
  const [assignedEmployeeId, setAssignedEmployeeId] = useState(
    initialCompany?.assignedEmployeeId ?? (canAssign ? currentUser.id : '')
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const isEditing = Boolean(initialCompany);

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

    if (!companyName.trim()) {
      setFieldErrors({ companyName: 'Company name is required.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const dto =
        isEditing && initialCompany
          ? await companiesApi.updateCompany(initialCompany.id, {
              companyName: companyName.trim(),
              industry: industry.trim() || null,
              website: website.trim() || null,
              ...(canAssign
                ? { assignedEmployeeId: assignedEmployeeId || null }
                : {}),
              expectedVersion,
            })
          : await companiesApi.createCompany({
              companyName: companyName.trim(),
              industry: industry.trim() || undefined,
              website: website.trim() || undefined,
              ...(canAssign && assignedEmployeeId
                ? { assignedEmployeeId }
                : {}),
            });

      onSaved?.(mapCompanyDto(dto).company);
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
        } else {
          setFormError(err.message);
        }
      } else {
        setFormError('Failed to save company.');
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
      aria-label={isEditing ? 'Edit Company' : 'Create New Company'}
    >
      <div className="w-full max-w-lg rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-popover)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              {isEditing ? 'Edit Company' : 'Create New Company'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {isEditing
                ? 'Update organization details'
                : 'Add a new client organization to the workspace'}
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

          <Input
            label="Company Name"
            required
            value={companyName}
            onChange={(e) => {
              setCompanyName(e.target.value);
              clearFieldError('companyName');
            }}
            error={fieldErrors.companyName}
            placeholder="e.g., Vertex Logistics Ltd"
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Industry"
              value={industry}
              onChange={(e) => {
                setIndustry(e.target.value);
                clearFieldError('industry');
              }}
              error={fieldErrors.industry}
              placeholder="e.g., Financial Services"
            />
            <Input
              label="Website"
              type="url"
              value={website}
              onChange={(e) => {
                setWebsite(e.target.value);
                clearFieldError('website');
              }}
              error={fieldErrors.website}
              placeholder="https://example.com"
            />
          </div>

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
                  : 'Create Company'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
