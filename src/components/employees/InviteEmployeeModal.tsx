'use client';

import React, { useMemo, useState } from 'react';
import { AlertCircle, ShieldAlert, UserPlus, X } from 'lucide-react';
import { Button, Input, Select } from '@/components/ui';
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--backdrop)] p-4">
      <div className="w-full max-w-lg rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-popover)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Invite Employee
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Creates Employee profile + Pending AuthAccount (48h activation TTL)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!canCreate ? (
          <div className="space-y-3 p-5">
            <div className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--status-lost)]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Access Restricted</p>
                <p className="mt-0.5 text-[var(--text-secondary)]">
                  You need <strong>Employees: Create</strong> permission to invite
                  new team members.
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <Button type="button" variant="secondary" onClick={handleClose}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 p-5">
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Zero-Inheritance Policy:</strong>{' '}
              Invited employees start with zero module permissions and no special
              authorities. Grant explicit access from their profile after invitation.
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-3 py-2 text-xs text-[var(--status-lost)]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Input
                  label="Full Name *"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="e.g., Ananya Sharma"
                />
              </div>

              <Input
                label="Work Email *"
                type="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="ananya@company.com"
              />

              <Input
                label="Phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
              />

              <Input
                label="Department"
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g., Sales"
              />

              <Input
                label="Designation (Metadata)"
                type="text"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="e.g., Account Executive"
              />

              <div className="sm:col-span-2">
                <Select
                  label="Reporting Manager (Optional)"
                  value={supervisorEmployeeId}
                  onChange={(e) => {
                    setSupervisorEmployeeId(e.target.value);
                    if (error) setError(null);
                  }}
                >
                  <option value="">No Reporting Manager (Top-Level)</option>
                  {activeManagers.map((mgr) => (
                    <option key={mgr.id} value={mgr.id}>
                      {mgr.fullName}
                      {mgr.designation ? ` — ${mgr.designation}` : ''}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
              <Button type="button" variant="secondary" onClick={handleClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                icon={<UserPlus className="h-3.5 w-3.5" />}
              >
                Send Invitation
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
