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
import { Button, Input, Select } from '@/components/ui';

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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Full Name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Deepika Kulkarni"
            />
            <Input
              label="Designation / Role"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              placeholder="e.g., VP Engineering"
            />
            <Input
              label="Email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
            />
            <Input
              label="Phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98200 00000"
            />
          </div>

          {!fixedCompanyId && (
            <Select
              label="Linked Company"
              required
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
            >
              {activeCompanies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </Select>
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

          <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={isPrimary}
              onChange={(e) => setIsPrimary(e.target.checked)}
              className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent)]"
            />
            Set as Primary Contact for this Company
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {isEditing ? 'Save Contact' : 'Add Contact'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
