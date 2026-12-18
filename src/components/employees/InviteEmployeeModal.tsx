'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ShieldAlert,
  UserPlus,
  X,
} from 'lucide-react';
import { Button, Input, Select } from '@/components/ui';
import { Employee } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import {
  hasAction,
  hasAuthority,
  selectCurrentPermissions,
} from '@/store/rbac';
import { employeesApi, mapListItemToFrontend } from '@/lib/api/employees';
import { ApiError } from '@/lib/api/client';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';

interface InviteEmployeeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInvited?: (employee: Employee) => void;
}

export function InviteEmployeeModal({
  isOpen,
  onClose,
  onInvited,
}: InviteEmployeeModalProps) {
  const permissions = useAppSelector(selectCurrentPermissions);
  const { employees: employeeOptions } = useEmployeeOptions();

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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [inviteResult, setInviteResult] = useState<{
    employee: Employee;
    activateUrl?: string;
  } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const activeManagers = useMemo(
    () =>
      [...employeeOptions]
        .filter((e) => !e.isArchived)
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [employeeOptions]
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
    setInviteResult(null);
    setCopiedUrl(false);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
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

    setIsSubmitting(true);
    setError(null);

    try {
      const createdDto = await employeesApi.createEmployee({
        fullName: trimmedName,
        email: normalizedEmail,
        phone: phone.trim() || undefined,
        department: department.trim() || undefined,
        designation: designation.trim() || undefined,
        supervisorEmployeeId: supervisorEmployeeId || null,
      });

      let activateUrl: string | undefined;
      try {
        const loginRes = await employeesApi.createLoginAccount(
          createdDto.id,
          'Create'
        );
        activateUrl = loginRes.activateUrl;
      } catch (loginErr) {
        if (!(loginErr instanceof ApiError && loginErr.status === 403)) {
          throw loginErr;
        }
      }

      const mapped = mapListItemToFrontend(createdDto).employee;
      setInviteResult({ employee: mapped, activateUrl });
      onInvited?.(mapped);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to invite employee. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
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
        ) : inviteResult ? (
          <div className="space-y-4 p-5">
            <div className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--status-won)]/30 bg-[var(--status-won)]/10 p-3 text-xs text-[var(--status-won)]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">
                  {inviteResult.activateUrl
                    ? 'Employee created & activation link generated'
                    : 'Invitation sent'}
                </p>
                <p className="mt-0.5 text-[var(--text-secondary)]">
                  {inviteResult.employee.fullName} ({inviteResult.employee.email}) has
                  been added with zero initial permissions.
                </p>
              </div>
            </div>

            {inviteResult.activateUrl && (
              <div>
                <p className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">
                  Development Activation Link (copy &amp; share)
                </p>
                <div className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
                  <span className="truncate font-mono text-[var(--text-primary)]">
                    {inviteResult.activateUrl}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(inviteResult.activateUrl!);
                      setCopiedUrl(true);
                      setTimeout(() => setCopiedUrl(false), 1500);
                    }}
                    className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[var(--status-won)]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-4">
              <Button type="button" variant="secondary" onClick={resetForm}>
                Invite Another
              </Button>
              <Button type="button" variant="primary" onClick={handleClose}>
                Done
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
                disabled={isSubmitting}
                icon={<UserPlus className="h-3.5 w-3.5" />}
              >
                {isSubmitting ? 'Sending...' : 'Send Invitation'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
