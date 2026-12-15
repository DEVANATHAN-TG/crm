'use client';

import React, { useMemo, useState } from 'react';
import { AlertCircle, ShieldAlert, UserPlus, X } from 'lucide-react';
import { AuthAccount, Employee, ReportingHierarchy } from '@/types/crm';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  hasAction,
  hasAuthority,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import { inviteEmployeeRecord } from '@/store/slices/employeeSlice';
import { initEmployeePermissions } from '@/store/slices/permissionSlice';
import { appendAuditLog } from '@/store/slices/crmSlice';

interface InviteEmployeeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInvited?: (employee: Employee) => void;
}

const ACTIVATION_TTL_MS = 48 * 60 * 60 * 1000;

export function InviteEmployeeModal({
  isOpen,
  onClose,
  onInvited,
}: InviteEmployeeModalProps) {
  const dispatch = useAppDispatch();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const employees = useAppSelector((s) => s.employees.employees);
  const authAccounts = useAppSelector((s) => s.employees.authAccounts);

  const canCreate =
    hasAction(permissions, 'Employees', 'Create') ||
    hasAuthority(permissions, 'Create Employee Accounts');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('');
  const [designation, setDesignation] = useState('');
  const [supervisorEmployeeId, setSupervisorEmployeeId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const activeManagers = useMemo(
    () =>
      employees
        .filter((e) => !e.isArchived)
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [employees]
  );

  if (!isOpen) return null;

  const resetForm = () => {
    setFullName('');
    setEmail('');
    setPhone('');
    setDepartment('');
    setDesignation('');
    setSupervisorEmployeeId('');
    setError(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) {
      setError('You do not have permission to invite employees.');
      return;
    }

    const trimmedName = fullName.trim();
    const normalizedEmail = email.trim().toLowerCase();
    if (!trimmedName || !normalizedEmail) {
      setError('Full name and work email are required.');
      return;
    }

    const emailTaken =
      employees.some((emp) => emp.email.toLowerCase() === normalizedEmail) ||
      authAccounts.some((acc) => acc.email.toLowerCase() === normalizedEmail);
    if (emailTaken) {
      setError(`An account with email "${normalizedEmail}" already exists.`);
      return;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiresIso = new Date(nowMs + ACTIVATION_TTL_MS).toISOString();
    const empId = `emp_${nowMs}`;
    const authId = `auth_${nowMs}`;

    const newEmployee: Employee = {
      id: empId,
      workspaceId: workspace.id,
      fullName: trimmedName,
      email: normalizedEmail,
      phone: phone.trim() || undefined,
      department: department.trim() || undefined,
      designation: designation.trim() || undefined,
      supervisorEmployeeId: supervisorEmployeeId || undefined,
      accountStatus: 'Pending',
      notificationPreferences: {
        leadAlerts: true,
        taskReminders: true,
        dealUpdates: true,
        systemAnnouncements: true,
      },
      isArchived: false,
      createdAt: nowIso,
    };

    const newAuthAccount: AuthAccount = {
      id: authId,
      workspaceId: workspace.id,
      employeeId: empId,
      email: normalizedEmail,
      status: 'Pending',
      activationExpiresAt: expiresIso,
      failedLoginAttempts: 0,
      createdAt: nowIso,
    };

    const hierarchyEdge: ReportingHierarchy | undefined = supervisorEmployeeId
      ? {
          id: `hier_${nowMs}`,
          workspaceId: workspace.id,
          employeeId: empId,
          supervisorEmployeeId,
          effectiveFrom: nowIso,
          updatedBy: currentUser.id,
        }
      : undefined;

    dispatch(
      inviteEmployeeRecord({
        employee: newEmployee,
        authAccount: newAuthAccount,
        hierarchyEdge,
      })
    );
    dispatch(initEmployeePermissions(empId));
    dispatch(
      appendAuditLog({
        actorId: currentUser.id,
        action: 'EMPLOYEE_INVITED',
        targetCollection: 'employees',
        targetId: empId,
        newValue: `${trimmedName} (${normalizedEmail}) — Pending 48h activation`,
      })
    );

    onInvited?.(newEmployee);
    resetForm();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
              <UserPlus className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Invite Employee
              </h2>
              <p className="text-xs text-slate-500">
                Creates Employee profile + Pending AuthAccount (48h activation TTL)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!canCreate ? (
          <div className="space-y-3 p-5">
            <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Access Restricted</p>
                <p className="mt-0.5">
                  You need <strong>Employees: Create</strong> permission to invite
                  new team members.
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 p-5">
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <strong>Zero-Inheritance Policy:</strong> Invited employees start
              with zero module permissions and no special authorities. Grant
              explicit access from their profile after invitation.
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="e.g., Ananya Sharma"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Work Email <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="ananya@company.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Phone
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Department
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g., Sales"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Designation{' '}
                  <span className="font-normal text-slate-400">
                    (Metadata only)
                  </span>
                </label>
                <input
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="e.g., Account Executive"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Reporting Manager{' '}
                  <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <select
                  value={supervisorEmployeeId}
                  onChange={(e) => {
                    setSupervisorEmployeeId(e.target.value);
                    if (error) setError(null);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="">No Reporting Manager (Top-Level)</option>
                  {activeManagers.map((mgr) => (
                    <option key={mgr.id} value={mgr.id}>
                      {mgr.fullName}
                      {mgr.designation ? ` — ${mgr.designation}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Send Invitation
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
