'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Employee, Lead, LeadStatus } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import {
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import { Button, Input, Select, Textarea } from '@/components/ui';

interface LeadFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialLead?: Lead | null;
  assignableEmployees: Employee[];
  onSave: (lead: Lead) => void;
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

export function LeadFormModal({
  isOpen,
  onClose,
  initialLead,
  assignableEmployees,
  onSave,
}: LeadFormModalProps) {
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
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
    initialLead?.assignedEmployeeId ?? currentUser.id
  );
  const [additionalNotes, setAdditionalNotes] = useState(
    initialLead?.additionalNotes ?? ''
  );

  if (!isOpen) return null;

  const isEditing = Boolean(initialLead);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !emailAddress.trim() || !serviceInterested.trim()) {
      return;
    }

    const nowIso = new Date().toISOString();
    const saved: Lead = {
      id: initialLead?.id ?? `lead_${Date.now()}`,
      workspaceId: workspace.id,
      fullName: fullName.trim(),
      emailAddress: emailAddress.trim(),
      phoneNumber: phoneNumber.trim() || undefined,
      companyName: companyName.trim() || undefined,
      serviceInterested: serviceInterested.trim(),
      leadSource,
      leadStatus,
      assignedEmployeeId: canAssign
        ? assignedEmployeeId || undefined
        : initialLead?.assignedEmployeeId ?? currentUser.id,
      additionalNotes: additionalNotes.trim() || undefined,
      createdBy: initialLead?.createdBy ?? currentUser.id,
      convertedAt: initialLead?.convertedAt,
      convertedCompanyId: initialLead?.convertedCompanyId,
      convertedContactId: initialLead?.convertedContactId,
      convertedDealId: initialLead?.convertedDealId,
      isArchived: initialLead?.isArchived ?? false,
      createdAt: initialLead?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    onSave(saved);
    onClose();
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
            <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
              {workspace.companyName} ·{' '}
              {isEditing
                ? 'Changes will be recorded in lead history'
                : 'Capture a new inbound or outbound enquiry'}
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

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Full Name *"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Karthik Raj"
            />

            <Input
              label="Email Address *"
              type="email"
              required
              value={emailAddress}
              onChange={(e) => setEmailAddress(e.target.value)}
              placeholder="name@company.com"
            />

            <Input
              label="Phone Number"
              type="text"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="+91 98450 00000"
            />

            <Input
              label="Company Name"
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g., NexGen Tech Pvt Ltd"
            />

            <div className="sm:col-span-2">
              <Input
                label="Service / Solution Interested *"
                type="text"
                required
                value={serviceInterested}
                onChange={(e) => setServiceInterested(e.target.value)}
                placeholder="e.g., AWS Cloud Migration & FinOps"
              />
            </div>

            <Select
              label="Lead Source"
              value={leadSource}
              onChange={(e) => setLeadSource(e.target.value)}
              options={workspace.leadSources.map((src) => ({
                value: src,
                label: src,
              }))}
            />

            <Select
              label="Lead Status"
              value={leadStatus}
              onChange={(e) => setLeadStatus(e.target.value as LeadStatus)}
              options={LEAD_STATUSES.map((st) => ({
                value: st,
                label: st,
              }))}
            />

            {canAssign && (
              <div className="sm:col-span-2">
                <Select
                  label="Assigned Owner"
                  value={assignedEmployeeId}
                  onChange={(e) => setAssignedEmployeeId(e.target.value)}
                  options={[
                    { value: '', label: 'Unassigned' },
                    ...assignableEmployees.map((emp) => ({
                      value: emp.id,
                      label: emp.designation
                        ? `${emp.fullName} (${emp.designation})`
                        : emp.fullName,
                    })),
                  ]}
                />
              </div>
            )}

            <div className="sm:col-span-2">
              <Textarea
                label="Additional Notes"
                rows={3}
                value={additionalNotes}
                onChange={(e) => setAdditionalNotes(e.target.value)}
                placeholder="Scope, budget expectations, or technical context..."
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {isEditing ? 'Save Changes' : 'Create Lead'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
