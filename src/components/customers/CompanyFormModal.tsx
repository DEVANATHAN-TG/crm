'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Company, Employee } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import {
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import { Button, Input, Select } from '@/components/ui';

interface CompanyFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCompany?: Company | null;
  assignableEmployees: Employee[];
  onSave: (company: Company) => void;
}

export function CompanyFormModal({
  isOpen,
  onClose,
  initialCompany,
  assignableEmployees,
  onSave,
}: CompanyFormModalProps) {
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const canAssign = hasAction(permissions, 'Customers', 'Assign');

  const [companyName, setCompanyName] = useState(
    initialCompany?.companyName ?? ''
  );
  const [industry, setIndustry] = useState(initialCompany?.industry ?? '');
  const [website, setWebsite] = useState(initialCompany?.website ?? '');
  const [location, setLocation] = useState(initialCompany?.location ?? '');
  const [assignedEmployeeId, setAssignedEmployeeId] = useState(
    initialCompany?.assignedEmployeeId ?? currentUser.id
  );

  if (!isOpen) return null;

  const isEditing = Boolean(initialCompany);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) return;

    const nowIso = new Date().toISOString();
    const saved: Company = {
      id: initialCompany?.id ?? `comp_${Date.now()}`,
      workspaceId: workspace.id,
      companyName: companyName.trim(),
      industry: industry.trim() || undefined,
      website: website.trim() || undefined,
      location: location.trim() || undefined,
      assignedEmployeeId: canAssign
        ? assignedEmployeeId || undefined
        : initialCompany?.assignedEmployeeId ?? currentUser.id,
      createdBy: initialCompany?.createdBy ?? currentUser.id,
      isArchived: initialCompany?.isArchived ?? false,
      createdAt: initialCompany?.createdAt ?? nowIso,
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
          <Input
            label="Company Name"
            required
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="e.g., Vertex Logistics Ltd"
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Industry"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="e.g., Financial Services"
            />
            <Input
              label="Location / City"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., Bengaluru, IN"
            />
          </div>

          <Input
            label="Website"
            type="url"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            placeholder="https://company.example"
          />

          {canAssign && (
            <Select
              label="Account Owner"
              value={assignedEmployeeId}
              onChange={(e) => setAssignedEmployeeId(e.target.value)}
            >
              <option value="">Unassigned</option>
              {assignableEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} {emp.designation ? `(${emp.designation})` : ''}
                </option>
              ))}
            </Select>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {isEditing ? 'Save Changes' : 'Create Company'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
