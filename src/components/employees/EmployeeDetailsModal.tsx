'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  Edit3,
  GitBranch,
  KeyRound,
  Mail,
  Phone,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Employee } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import {
  buildEmptyZeroInheritancePermissions,
  getDirectReportIds,
  hasAction,
  hasAuthority,
  isActivationExpired,
  selectCurrentPermissions,
} from '@/store/rbac';
import {
  ALL_MODULES,
  MODULE_APPLICABLE_ACTIONS,
} from '@/components/employees/employeeHelpers';
import { StatusDot, Button } from '@/components/ui';
import { formatDateTime, formatRelativeTime } from '@/lib/formatters';

interface EmployeeDetailsModalProps {
  isOpen: boolean;
  employee: Employee | null;
  onClose: () => void;
}

export function EmployeeDetailsModal({
  isOpen,
  employee,
  onClose,
}: EmployeeDetailsModalProps) {
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentPermissions = useAppSelector(selectCurrentPermissions);
  const employees = useAppSelector((s) => s.employees.employees);
  const authAccounts = useAppSelector((s) => s.employees.authAccounts);
  const reportingHierarchy = useAppSelector(
    (s) => s.employees.reportingHierarchy
  );
  const userPermissionsMap = useAppSelector(
    (s) => s.permissions.userPermissionsMap
  );

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const canEditEmployee =
    hasAction(currentPermissions, 'Employees', 'Edit') ||
    hasAuthority(currentPermissions, 'Manage Employee Permissions') ||
    hasAuthority(currentPermissions, 'Manage Login Accounts') ||
    hasAuthority(currentPermissions, 'Manage Reporting Hierarchy');

  const authAccount = useMemo(
    () =>
      employee
        ? authAccounts.find((a) => a.employeeId === employee.id) ?? null
        : null,
    [authAccounts, employee]
  );

  const empPermissions = useMemo(() => {
    if (!employee) return null;
    return (
      userPermissionsMap[employee.id] ??
      buildEmptyZeroInheritancePermissions(employee.id)
    );
  }, [userPermissionsMap, employee]);

  const supervisor = useMemo(() => {
    if (!employee) return null;
    const edge = reportingHierarchy.find((h) => h.employeeId === employee.id);
    const supId = edge?.supervisorEmployeeId ?? employee.supervisorEmployeeId;
    if (!supId) return null;
    return employees.find((e) => e.id === supId) ?? null;
  }, [employee, reportingHierarchy, employees]);

  const directReportCount = useMemo(() => {
    if (!employee) return 0;
    return getDirectReportIds(employee.id, reportingHierarchy, employees).length;
  }, [employee, reportingHierarchy, employees]);

  if (!isOpen || !employee || !empPermissions) return null;

  const isWorkspaceOwner = employee.id === workspace.ownerEmployeeId;
  const authStatus = authAccount?.status ?? employee.accountStatus;
  const expired = isActivationExpired(authAccount, now);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--backdrop)] p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-popover)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
          <div className="flex items-center gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  {employee.fullName}
                </h2>
                <StatusDot status={authStatus} />
                {employee.isArchived && (
                  <StatusDot status="Archived" tone="muted" />
                )}
                {isWorkspaceOwner && (
                  <span className="inline-flex items-center gap-1 rounded bg-[var(--accent-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                    <ShieldCheck className="h-3 w-3" />
                    Workspace Owner
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Employee ID: <span className="font-mono">{employee.id}</span> ·{' '}
                {employee.designation || 'No designation'} (Metadata)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Profile & Auth/Reporting Grid */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Profile Summary */}
            <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Profile Metadata
              </h3>
              <dl className="mt-3 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--text-secondary)]">Email</dt>
                  <dd className="flex items-center gap-1 font-medium text-[var(--text-primary)]">
                    <Mail className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    {employee.email}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--text-secondary)]">Phone</dt>
                  <dd className="flex items-center gap-1 font-medium text-[var(--text-primary)]">
                    <Phone className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    {employee.phone || '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--text-secondary)]">Department</dt>
                  <dd className="font-medium text-[var(--text-primary)]">
                    {employee.department || '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--text-secondary)]">Designation (Metadata)</dt>
                  <dd className="font-medium text-[var(--text-primary)]">
                    {employee.designation || '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--text-secondary)]">Created At</dt>
                  <dd className="text-[var(--text-secondary)] tabular-nums">
                    {formatDateTime(employee.createdAt, workspace.timeZone)}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Auth Account & Reporting Line */}
            <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <KeyRound className="h-3.5 w-3.5" />
                Auth Account &amp; Reporting Line
              </h3>
              <dl className="mt-3 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--text-secondary)]">Auth Status</dt>
                  <dd className="flex items-center gap-1.5">
                    <StatusDot status={authStatus} />
                    {expired && (
                      <span className="rounded bg-[var(--status-lost)]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--status-lost)]">
                        Expired
                      </span>
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--text-secondary)]">Last Login</dt>
                  <dd className="font-medium text-[var(--text-primary)] tabular-nums">
                    {authAccount?.lastLoginAt
                      ? formatRelativeTime(
                          authAccount.lastLoginAt,
                          workspace.timeZone,
                          now
                        )
                      : 'Never'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--text-secondary)]">Failed Login Attempts</dt>
                  <dd className="font-semibold text-[var(--text-primary)] tabular-nums">
                    {authAccount?.failedLoginAttempts ?? 0}
                  </dd>
                </div>
                {authStatus === 'Pending' &&
                  authAccount?.activationExpiresAt && (
                    <div className="flex items-center justify-between gap-2">
                      <dt className="flex items-center gap-1 text-[var(--text-secondary)]">
                        <Clock className="h-3 w-3" />
                        Activation Expires
                      </dt>
                      <dd className="font-medium text-[var(--status-proposal)] tabular-nums">
                        {formatDateTime(
                          authAccount.activationExpiresAt,
                          workspace.timeZone
                        )}
                      </dd>
                    </div>
                  )}
                <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2">
                  <dt className="flex items-center gap-1 text-[var(--text-secondary)]">
                    <GitBranch className="h-3 w-3" />
                    Reporting Manager
                  </dt>
                  <dd className="font-semibold text-[var(--text-primary)]">
                    {supervisor ? supervisor.fullName : 'Top-Level (None)'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--text-secondary)]">Direct Reports</dt>
                  <dd className="font-semibold text-[var(--text-primary)] tabular-nums">
                    {directReportCount}
                  </dd>
                </div>
              </dl>
            </section>
          </div>

          {/* Granted Permissions Summary (Read-Only, no Visibility Scope) */}
          <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Granted Permissions Summary
              </h3>
              {empPermissions.isWorkspaceOwner && (
                <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--status-won)]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--status-won)]">
                  <CheckCircle2 className="h-3 w-3" />
                  Full Owner Access
                </span>
              )}
            </div>

            <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)]">
              <table className="min-w-full divide-y divide-[var(--border)] text-left text-xs">
                <thead className="bg-[var(--surface-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3.5 py-2">Module</th>
                    <th className="px-3.5 py-2">Granted Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {ALL_MODULES.map((mod) => {
                    const rule = empPermissions.modulePermissions[mod];
                    const applicable = MODULE_APPLICABLE_ACTIONS[mod];
                    const granted = empPermissions.isWorkspaceOwner
                      ? applicable
                      : (rule?.actions ?? []).filter((a) =>
                          applicable.includes(a)
                        );
                    const scopeLabel = empPermissions.isWorkspaceOwner
                      ? 'AllWorkspaceRecords'
                      : rule?.scope ?? 'OwnRecords';

                    return (
                      <tr key={mod}>
                        <td className="px-3.5 py-2 font-semibold text-[var(--text-primary)]">
                          {mod}
                          <span className="ml-1.5 text-[10px] font-normal text-[var(--text-muted)]">
                            ({scopeLabel})
                          </span>
                        </td>
                        <td className="px-3.5 py-2">
                          {granted.length === 0 ? (
                            <span className="text-[var(--text-muted)]">No access</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {granted.map((act) => (
                                <span
                                  key={act}
                                  className="rounded bg-[var(--accent-tint)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]"
                                >
                                  {act}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border)] bg-[var(--surface-subtle)] px-6 py-3.5">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
          {canEditEmployee && (
            <Link href={`/employees/${employee.id}`} onClick={onClose}>
              <Button
                variant="primary"
                size="sm"
                icon={<Edit3 className="h-3.5 w-3.5" />}
              >
                Edit Employee
              </Button>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
