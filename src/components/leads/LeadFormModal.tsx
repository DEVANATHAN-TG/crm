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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isEditing ? 'Edit Lead' : 'Create New Lead'}
            </h2>
            <p className="text-xs text-slate-500">
              {workspace.companyName} ·{' '}
              {isEditing
                ? 'Changes will be recorded in append-only lead history'
                : 'Capture new inbound or outbound IT service inquiry'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Karthik Raj"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Email Address <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                required
                value={emailAddress}
                onChange={(e) => setEmailAddress(e.target.value)}
                placeholder="name@company.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Phone Number
              </label>
              <input
                type="text"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+91 98450 00000"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Company Name
              </label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g., NexGen Tech Pvt Ltd"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Service / Solution Interested{' '}
                <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={serviceInterested}
                onChange={(e) => setServiceInterested(e.target.value)}
                placeholder="e.g., AWS Cloud Migration & FinOps"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Lead Source
              </label>
              <select
                value={leadSource}
                onChange={(e) => setLeadSource(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              >
                {workspace.leadSources.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Lead Status
              </label>
              <select
                value={leadStatus}
                onChange={(e) => setLeadStatus(e.target.value as LeadStatus)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              >
                {LEAD_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            {canAssign && (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Assigned Owner
                </label>
                <select
                  value={assignedEmployeeId}
                  onChange={(e) => setAssignedEmployeeId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
                >
                  <option value="">Unassigned</option>
                  {assignableEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.designation})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Additional Notes
              </label>
              <textarea
                rows={3}
                value={additionalNotes}
                onChange={(e) => setAdditionalNotes(e.target.value)}
                placeholder="Scope, budget expectations, or technical context..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              {isEditing ? 'Save Changes' : 'Create Lead'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
