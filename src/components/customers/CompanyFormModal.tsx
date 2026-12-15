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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isEditing ? 'Edit Company' : 'Create New Company'}
            </h2>
            <p className="text-xs text-slate-500">
              {isEditing
                ? 'Updates are appended to company_histories'
                : 'Add a new client organization to the workspace'}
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
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Company Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g., Vertex Logistics Ltd"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Industry
              </label>
              <input
                type="text"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="e.g., Financial Services"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Location / City
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Bengaluru, IN"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Website
            </label>
            <input
              type="url"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://company.example"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
            />
          </div>

          {canAssign && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Account Owner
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
              {isEditing ? 'Save Changes' : 'Create Company'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
