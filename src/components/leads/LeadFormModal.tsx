'use client';

import React, { useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { Lead, LeadStatus } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import {
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { leadsApi } from '@/lib/api/leads';
import { ApiError } from '@/lib/api/client';
import { Button, Input, Select, Textarea } from '@/components/ui';

interface LeadFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialLead?: Lead | null;
  expectedVersion?: number;
  onSaved?: (lead: Lead) => void;
}

const LEAD_STATUSES: LeadStatus[] = [
  'New',
  'Contacted',
  'Qualified',
  'Proposal Sent',
  'Negotiation',
  'Won',
  'Lost',
];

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

export function LeadFormModal({
  isOpen,
  onClose,
  initialLead,
  expectedVersion = 0,
  onSaved,
}: LeadFormModalProps) {
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const { employees: assignableEmployees } = useEmployeeOptions();
  const canAssign = hasAction(permissions, 'Leads', 'Assign');

  const [fullName, setFullName] = useState(initialLead?.fullName ?? '');
  const [emailAddress, setEmailAddress] = useState(
    initialLead?.emailAddress ?? ''
  );
  const [phoneNumber, setPhoneNumber] = useState(
    initialLead?.phoneNumber ?? ''
  );
  const [companyName, setCompanyName] = useState(
    initialLead?.companyName ?? ''
  );
  const [serviceInterested, setServiceInterested] = useState(
    initialLead?.serviceInterested ?? ''
  );
  const [leadSource, setLeadSource] = useState(
    initialLead?.leadSource ?? workspace.leadSources[0] ?? 'Website'
  );
  const [leadStatus, setLeadStatus] = useState<LeadStatus>(
    initialLead?.leadStatus ?? 'New'
  );
  const [assignedEmployeeId, setAssignedEmployeeId] = useState(
    initialLead?.assignedEmployeeId ?? (canAssign ? currentUser.id : '')
  );
  const [additionalNotes, setAdditionalNotes] = useState(
    initialLead?.additionalNotes ?? ''
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const isEditing = Boolean(initialLead);

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const localErrors: Record<string, string> = {};
    if (!fullName.trim()) localErrors.fullName = 'Full name is required.';
    if (!emailAddress.trim()) localErrors.emailAddress = 'Email is required.';
    if (!phoneNumber.trim()) localErrors.phoneNumber = 'Phone number is required.';
    if (!serviceInterested.trim()) {
      localErrors.serviceInterested = 'Service interested is required.';
    }
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      let savedDto;
      if (isEditing && initialLead) {
        savedDto = await leadsApi.updateLead(initialLead.id, {
          fullName: fullName.trim(),
          emailAddress: emailAddress.trim().toLowerCase(),
          phoneNumber: phoneNumber.trim(),
          companyName: companyName.trim() || null,
          serviceInterested: serviceInterested.trim(),
          leadSource,
          leadStatus,
          ...(canAssign
            ? { assignedEmployeeId: assignedEmployeeId || null }
            : {}),
          additionalNotes: additionalNotes.trim() || null,
          expectedVersion,
        });
      } else {
        savedDto = await leadsApi.createLead({
          fullName: fullName.trim(),
          emailAddress: emailAddress.trim().toLowerCase(),
          phoneNumber: phoneNumber.trim(),
          companyName: companyName.trim() || undefined,
          serviceInterested: serviceInterested.trim(),
          leadSource,
          leadStatus,
          ...(canAssign && assignedEmployeeId
            ? { assignedEmployeeId }
            : {}),
          additionalNotes: additionalNotes.trim() || undefined,
        });
      }

      const mapped: Lead = {
        id: savedDto.id ?? savedDto._id ?? '',
        workspaceId: String(savedDto.workspaceId),
        fullName: savedDto.fullName,
        emailAddress: savedDto.emailAddress,
        phoneNumber: savedDto.phoneNumber,
        companyName: savedDto.companyName,
        serviceInterested: savedDto.serviceInterested ?? '',
        leadSource: savedDto.leadSource ?? leadSource,
        leadStatus: savedDto.leadStatus,
        assignedEmployeeId: savedDto.assignedEmployeeId
          ? String(savedDto.assignedEmployeeId)
          : undefined,
        additionalNotes: savedDto.additionalNotes,
        createdBy: String(savedDto.createdBy),
        convertedAt: savedDto.convertedAt ?? undefined,
        convertedCompanyId: savedDto.convertedCompanyId
          ? String(savedDto.convertedCompanyId)
          : undefined,
        convertedContactId: savedDto.convertedContactId
          ? String(savedDto.convertedContactId)
          : undefined,
        convertedDealId: savedDto.convertedDealId
          ? String(savedDto.convertedDealId)
          : undefined,
        isArchived: savedDto.isArchived,
        createdAt: savedDto.createdAt,
        updatedAt: savedDto.updatedAt,
      };

      onSaved?.(mapped);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 400 && err.details) {
          const parsed = extractFieldErrors(err.details);
          if (Object.keys(parsed).length > 0) {
            setFieldErrors(parsed);
          } else {
            setFormError(err.message);
          }
        } else if (err.status === 409 && err.code === 'VERSION_CONFLICT') {
          setFormError(
            'This record was changed by someone else. Reload and try again.'
          );
        } else if (err.status === 409) {
          const lowerMsg = err.message.toLowerCase();
          if (lowerMsg.includes('email') && lowerMsg.includes('phone')) {
            setFieldErrors({
              emailAddress: 'An active lead with this email or phone already exists.',
              phoneNumber: 'An active lead with this email or phone already exists.',
            });
          } else if (lowerMsg.includes('email')) {
            setFieldErrors({ emailAddress: err.message });
          } else if (lowerMsg.includes('phone')) {
            setFieldErrors({ phoneNumber: err.message });
          } else {
            setFormError(err.message);
          }
        } else {
          setFormError(err.message);
        }
      } else {
        setFormError('Failed to save lead. Please try again.');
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
      aria-label={isEditing ? 'Edit Lead' : 'Create New Lead'}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-drawer)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              {isEditing ? 'Edit Lead' : 'Create New Lead'}
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
              {isEditing
                ? 'Update lead qualification details and ownership.'
                : 'Capture an inbound or outbound sales inquiry.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-3 py-2.5 text-xs text-[var(--status-lost)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Full Name"
              type="text"
              required
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                clearFieldError('fullName');
              }}
              error={fieldErrors.fullName}
              placeholder="e.g., Arjun Mehta"
            />
            <Input
              label="Email Address"
              type="email"
              required
              value={emailAddress}
              onChange={(e) => {
                setEmailAddress(e.target.value);
                clearFieldError('emailAddress');
              }}
              error={fieldErrors.emailAddress}
              placeholder="arjun@company.com"
            />
            <Input
              label="Phone Number"
              type="tel"
              required
              value={phoneNumber}
              onChange={(e) => {
                setPhoneNumber(e.target.value);
                clearFieldError('phoneNumber');
              }}
              error={fieldErrors.phoneNumber}
              placeholder="+91 98765 43210"
            />
            <Input
              label="Company Name"
              type="text"
              value={companyName}
              onChange={(e) => {
                setCompanyName(e.target.value);
                clearFieldError('companyName');
              }}
              error={fieldErrors.companyName}
              placeholder="e.g., Acme Corp"
            />
            <Input
              label="Service Interested"
              type="text"
              required
              value={serviceInterested}
              onChange={(e) => {
                setServiceInterested(e.target.value);
                clearFieldError('serviceInterested');
              }}
              error={fieldErrors.serviceInterested}
              placeholder="e.g., Cloud Migration"
            />
            <Select
              label="Lead Source"
              value={leadSource}
              onChange={(e) => {
                setLeadSource(e.target.value);
                clearFieldError('leadSource');
              }}
              error={fieldErrors.leadSource}
              options={workspace.leadSources.map((src) => ({
                value: src,
                label: src,
              }))}
            />
            <Select
              label="Status"
              value={leadStatus}
              onChange={(e) => setLeadStatus(e.target.value as LeadStatus)}
              options={LEAD_STATUSES.map((s) => ({ value: s, label: s }))}
            />
            {canAssign && (
              <Select
                label="Assigned To"
                value={assignedEmployeeId}
                onChange={(e) => {
                  setAssignedEmployeeId(e.target.value);
                  clearFieldError('assignedEmployeeId');
                }}
                error={fieldErrors.assignedEmployeeId}
              >
                <option value="">Unassigned</option>
                {assignableEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </Select>
            )}
          </div>

          <Textarea
            label="Additional Notes"
            rows={3}
            value={additionalNotes}
            onChange={(e) => setAdditionalNotes(e.target.value)}
            placeholder="Qualification notes, budget hints, timeline..."
          />

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting
                ? 'Saving...'
                : isEditing
                  ? 'Save Changes'
                  : 'Create Lead'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
