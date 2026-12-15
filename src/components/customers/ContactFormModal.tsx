'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Company, Contact, Employee } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import {
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';

interface ContactFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialContact?: Contact | null;
  companies: Company[];
  fixedCompanyId?: string;
  assignableEmployees: Employee[];
  onSave: (contact: Contact) => void;
}

export function ContactFormModal({
  isOpen,
  onClose,
  initialContact,
  companies,
  fixedCompanyId,
  assignableEmployees,
  onSave,
}: ContactFormModalProps) {
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const canAssign = hasAction(permissions, 'Customers', 'Assign');

  const activeCompanies = companies.filter((c) => !c.isArchived);

  const [fullName, setFullName] = useState(initialContact?.fullName ?? '');
  const [email, setEmail] = useState(initialContact?.email ?? '');
  const [phone, setPhone] = useState(initialContact?.phone ?? '');
  const [designation, setDesignation] = useState(
    initialContact?.designation ?? ''
  );
  const [companyId, setCompanyId] = useState(
    fixedCompanyId ??
      initialContact?.companyId ??
      activeCompanies[0]?.id ??
      ''
  );
  const [isPrimary, setIsPrimary] = useState(
    initialContact?.isPrimary ?? false
  );
  const [assignedEmployeeId, setAssignedEmployeeId] = useState(
    initialContact?.assignedEmployeeId ?? currentUser.id
  );

  if (!isOpen) return null;

  const isEditing = Boolean(initialContact);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim() || !companyId) return;

    const nowIso = new Date().toISOString();
    const saved: Contact = {
      id: initialContact?.id ?? `cont_${Date.now()}`,
      workspaceId: workspace.id,
      fullName: fullName.trim(),
      email: email.trim(),
      phone: phone.trim() || '—',
      companyId,
      designation: designation.trim() || undefined,
      isPrimary,
      assignedEmployeeId: canAssign
        ? assignedEmployeeId || undefined
        : initialContact?.assignedEmployeeId ?? currentUser.id,
      sourceLeadId: initialContact?.sourceLeadId,
      isArchived: initialContact?.isArchived ?? false,
      createdAt: initialContact?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    onSave(saved);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isEditing ? 'Edit Contact' : 'Add Contact'}
            </h2>
            <p className="text-xs text-slate-500">
              {workspace.companyName} · Stakeholder directory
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
                placeholder="e.g., Deepika Kulkarni"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Designation / Role
              </label>
              <input
                type="text"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="e.g., VP Engineering"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Email <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Phone
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98200 00000"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              />
            </div>
          </div>

          {!fixedCompanyId && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Linked Company <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={companyId}
                onChange={(e) => setCompanyId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              >
                {activeCompanies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName}
                  </option>
                ))}
              </select>
            </div>
          )}

          {canAssign && (
            <div>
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
                    {emp.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={isPrimary}
              onChange={(e) => setIsPrimary(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            Set as Primary Contact for this Company
          </label>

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
              {isEditing ? 'Save Contact' : 'Add Contact'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
