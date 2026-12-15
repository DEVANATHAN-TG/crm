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
  User,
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
import { StatusBadge } from '@/components/shared/StatusBadge';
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
              <User className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  {employee.fullName}
                </h2>
                <StatusBadge status={authStatus} />
                {employee.isArchived && <StatusBadge status="Archived" />}
                {isWorkspaceOwner && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                    <ShieldCheck className="h-3 w-3" />
                    Workspace Owner
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Employee ID: <span className="font-mono">{employee.id}</span> ·{' '}
                {employee.designation || 'No designation'} (Metadata)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Profile & Auth/Reporting Grid */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Profile Summary */}
            <section className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Profile Metadata
              </h3>
              <dl className="mt-3 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Email</dt>
                  <dd className="flex items-center gap-1 font-medium text-slate-900">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    {employee.email}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Phone</dt>
                  <dd className="flex items-center gap-1 font-medium text-slate-900">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    {employee.phone || '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Department</dt>
                  <dd className="font-medium text-slate-900">
                    {employee.department || '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Designation (Metadata)</dt>
                  <dd className="font-medium text-slate-900">
                    {employee.designation || '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Created At</dt>
                  <dd className="text-slate-700">
                    {formatDateTime(employee.createdAt, workspace.timeZone)}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Auth Account & Reporting Line */}
            <section className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <KeyRound className="h-3.5 w-3.5" />
                Auth Account &amp; Reporting Line
              </h3>
              <dl className="mt-3 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Auth Status</dt>
                  <dd className="flex items-center gap-1.5">
                    <StatusBadge status={authStatus} />
                    {expired && (
                      <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                        Expired
                      </span>
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Last Login</dt>
                  <dd className="font-medium text-slate-900">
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
                  <dt className="text-slate-500">Failed Login Attempts</dt>
                  <dd className="font-semibold text-slate-900">
                    {authAccount?.failedLoginAttempts ?? 0}
                  </dd>
                </div>
                {authStatus === 'Pending' &&
                  authAccount?.activationExpiresAt && (
                    <div className="flex items-center justify-between gap-2">
                      <dt className="flex items-center gap-1 text-slate-500">
                        <Clock className="h-3 w-3" />
                        Activation Expires
                      </dt>
                      <dd className="font-medium text-amber-800">
                        {formatDateTime(
                          authAccount.activationExpiresAt,
                          workspace.timeZone
                        )}
                      </dd>
                    </div>
                  )}
                <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2">
                  <dt className="flex items-center gap-1 text-slate-500">
                    <GitBranch className="h-3 w-3" />
                    Reporting Manager
                  </dt>
                  <dd className="font-semibold text-slate-900">
                    {supervisor ? supervisor.fullName : 'Top-Level (None)'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Direct Reports</dt>
                  <dd className="font-semibold text-slate-900">
                    {directReportCount}
                  </dd>
                </div>
              </dl>
            </section>
          </div>

          {/* Granted Permissions Summary (Read-Only, no Visibility Scope) */}
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Granted Permissions Summary
              </h3>
              {empPermissions.isWorkspaceOwner && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" />
                  Full Owner Access
                </span>
              )}
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-3.5 py-2">Module</th>
                    <th className="px-3.5 py-2">Granted Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ALL_MODULES.map((mod) => {
                    const applicable = MODULE_APPLICABLE_ACTIONS[mod];
                    const granted = empPermissions.isWorkspaceOwner
                      ? applicable
                      : (
                          empPermissions.modulePermissions[mod]?.actions ?? []
                        ).filter((a) => applicable.includes(a));

                    return (
                      <tr key={mod}>
                        <td className="px-3.5 py-2 font-semibold text-slate-900">
                          {mod}
                        </td>
                        <td className="px-3.5 py-2">
                          {granted.length === 0 ? (
                            <span className="text-slate-400">No access</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {granted.map((act) => (
                                <span
                                  key={act}
                                  className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700"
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

            {/* Special Authorities */}
            <div className="mt-3 pt-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Special Authorities
              </p>
              {empPermissions.isWorkspaceOwner ? (
                <p className="mt-1 text-xs font-medium text-emerald-700">
                  All 7 Special Authorities granted (Workspace Owner).
                </p>
              ) : empPermissions.specialAuthorities.length === 0 ? (
                <p className="mt-1 text-xs text-slate-500">
                  No special authorities granted.
                </p>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {empPermissions.specialAuthorities.map((auth) => (
                    <span
                      key={auth}
                      className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-800"
                    >
                      {auth}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
          {canEditEmployee && (
            <Link
              href={`/employees/${employee.id}`}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Employee
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
