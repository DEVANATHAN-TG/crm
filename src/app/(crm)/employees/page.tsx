'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  CheckCircle2,
  Edit3,
  Eye,
  GitBranch,
  LayoutList,
  MailCheck,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldOff,
  UserCheck,
  UserCog,
  UserPlus,
  X,
} from 'lucide-react';
import { AuthAccount, Employee } from '@/types/crm';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  canAccessRecord,
  hasAction,
  hasAuthority,
  isActivationExpired,
  selectCurrentPermissions,
  selectCurrentUser,
  wouldCreateHierarchyCycle,
} from '@/store/rbac';
import {
  toggleArchiveEmployee,
  updateAuthAccount,
  updateReportingManager,
} from '@/store/slices/employeeSlice';
import { appendAuditLog } from '@/store/slices/crmSlice';
import { formatRelativeTime } from '@/lib/formatters';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ArchiveConfirmModal } from '@/components/shared/ArchiveConfirmModal';
import { Pagination } from '@/components/shared/Pagination';
import { InviteEmployeeModal } from '@/components/employees/InviteEmployeeModal';
import { EmployeeDetailsModal } from '@/components/employees/EmployeeDetailsModal';
import { OrgHierarchyTree } from '@/components/employees/OrgHierarchyTree';

type AuthStatusFilter = 'All' | 'Active' | 'Pending' | 'Deactivated';
type ViewMode = 'table' | 'tree';

export default function EmployeesDirectoryPage() {
  const dispatch = useAppDispatch();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const employees = useAppSelector((s) => s.employees.employees);
  const authAccounts = useAppSelector((s) => s.employees.authAccounts);
  const reportingHierarchy = useAppSelector(
    (s) => s.employees.reportingHierarchy
  );

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const canViewEmployees = hasAction(permissions, 'Employees', 'View');
  const canCreateEmployees =
    hasAction(permissions, 'Employees', 'Create') ||
    hasAuthority(permissions, 'Create Employee Accounts');
  const canEditEmployees =
    hasAction(permissions, 'Employees', 'Edit') ||
    hasAuthority(permissions, 'Manage Employee Permissions') ||
    hasAuthority(permissions, 'Manage Login Accounts') ||
    hasAuthority(permissions, 'Manage Reporting Hierarchy');
  const canAssignManager =
    hasAction(permissions, 'Employees', 'Assign') ||
    hasAuthority(permissions, 'Manage Reporting Hierarchy');
  const canManageAuth =
    hasAction(permissions, 'Employees', 'Edit') ||
    hasAction(permissions, 'Employees', 'Configure') ||
    hasAuthority(permissions, 'Manage Login Accounts');
  const canArchiveEmployees = hasAction(permissions, 'Employees', 'Delete');

  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<AuthStatusFilter>('All');
  const [showArchived, setShowArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [detailsTarget, setDetailsTarget] = useState<Employee | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Employee | null>(null);
  const [reassignTarget, setReassignTarget] = useState<Employee | null>(null);
  const [selectedSupervisorId, setSelectedSupervisorId] = useState<string>('');
  const [actionBanner, setActionBanner] = useState<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);

  const authByEmployeeId = useMemo(() => {
    const map = new Map<string, AuthAccount>();
    for (const acc of authAccounts) {
      map.set(acc.employeeId, acc);
    }
    return map;
  }, [authAccounts]);

  const employeeById = useMemo(() => {
    const map = new Map<string, Employee>();
    for (const emp of employees) {
      map.set(emp.id, emp);
    }
    return map;
  }, [employees]);

  const scopedEmployees = useMemo(() => {
    return employees.filter((emp) =>
      canAccessRecord({
        permissions,
        currentUserId: currentUser.id,
        module: 'Employees',
        ownerId: emp.id,
        assignedToId: emp.id,
        reportingHierarchy,
        employees,
      })
    );
  }, [employees, permissions, currentUser.id, reportingHierarchy]);

  const summaryMetrics = useMemo(() => {
    const activeNonArchived = scopedEmployees.filter((e) => !e.isArchived);
    let activeCount = 0;
    let pendingCount = 0;
    let deactivatedCount = 0;

    for (const emp of activeNonArchived) {
      const auth = authByEmployeeId.get(emp.id);
      const status = auth?.status ?? emp.accountStatus;
      if (status === 'Active') activeCount += 1;
      else if (status === 'Pending') pendingCount += 1;
      else if (status === 'Deactivated') deactivatedCount += 1;
    }

    return { activeCount, pendingCount, deactivatedCount };
  }, [scopedEmployees, authByEmployeeId]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return scopedEmployees
      .filter((emp) => {
        if (!showArchived && emp.isArchived) return false;

        const auth = authByEmployeeId.get(emp.id);
        const status = auth?.status ?? emp.accountStatus;
        if (statusFilter !== 'All' && status !== statusFilter) return false;

        if (q) {
          const matchesName = emp.fullName.toLowerCase().includes(q);
          const matchesEmail = emp.email.toLowerCase().includes(q);
          const matchesDesignation = (emp.designation ?? '')
            .toLowerCase()
            .includes(q);
          if (!matchesName && !matchesEmail && !matchesDesignation) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [
    scopedEmployees,
    showArchived,
    authByEmployeeId,
    statusFilter,
    searchQuery,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedEmployees = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredEmployees.slice(start, start + pageSize);
  }, [filteredEmployees, safePage, pageSize]);

  const handleAuthAction = (
    emp: Employee,
    action: 'Activate' | 'Deactivate' | 'ResendInvite'
  ) => {
    if (action === 'Deactivate' && emp.id === workspace.ownerEmployeeId) {
      setActionBanner({
        tone: 'error',
        message: 'Workspace Owner cannot be deactivated.',
      });
      return;
    }

    const nowMs = Date.now();
    dispatch(
      updateAuthAccount({
        employeeId: emp.id,
        action,
        nowMs,
        nowIso: new Date(nowMs).toISOString(),
      })
    );
    dispatch(
      appendAuditLog({
        actorId: currentUser.id,
        action:
          action === 'Activate'
            ? 'AUTH_ACTIVATED'
            : action === 'Deactivate'
              ? 'AUTH_DEACTIVATED'
              : 'AUTH_INVITE_RESENT',
        targetCollection: 'auth_accounts',
        targetId: authByEmployeeId.get(emp.id)?.id ?? emp.id,
        newValue: `${emp.fullName} (${emp.email})`,
      })
    );

    const labelMap = {
      Activate: `Reactivated auth account for ${emp.fullName}.`,
      Deactivate: `Deactivated auth account for ${emp.fullName}.`,
      ResendInvite: `Resent 48h activation invite to ${emp.email}.`,
    };
    setActionBanner({ tone: 'success', message: labelMap[action] });
  };

  const openReassignModal = (emp: Employee) => {
    setReassignTarget(emp);
    setSelectedSupervisorId(emp.supervisorEmployeeId ?? '');
  };

  const handleReassignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassignTarget) return;

    const newSup = selectedSupervisorId || undefined;
    if (
      newSup &&
      wouldCreateHierarchyCycle(reassignTarget.id, newSup, reportingHierarchy)
    ) {
      setActionBanner({
        tone: 'error',
        message: 'Cannot assign this manager because it would create a cycle.',
      });
      return;
    }

    const prevMgr = reassignTarget.supervisorEmployeeId
      ? employeeById.get(reassignTarget.supervisorEmployeeId)?.fullName ??
        reassignTarget.supervisorEmployeeId
      : 'Top-Level';
    const mgrName = newSup
      ? employeeById.get(newSup)?.fullName ?? 'Selected Manager'
      : 'Top-Level (No Manager)';

    dispatch(
      updateReportingManager({
        employeeId: reassignTarget.id,
        newSupervisorId: newSup,
        updatedBy: currentUser.id,
      })
    );
    dispatch(
      appendAuditLog({
        actorId: currentUser.id,
        action: 'HIERARCHY_UPDATED',
        targetCollection: 'reporting_hierarchies',
        targetId: reassignTarget.id,
        previousValue: prevMgr,
        newValue: mgrName,
      })
    );

    setActionBanner({
      tone: 'success',
      message: `Updated reporting manager for ${reassignTarget.fullName} to ${mgrName}.`,
    });
    setReassignTarget(null);
  };

  const handleArchiveConfirm = () => {
    if (!archiveTarget) return;
    if (archiveTarget.id === workspace.ownerEmployeeId) {
      setActionBanner({
        tone: 'error',
        message: 'Workspace Owner cannot be archived.',
      });
      setArchiveTarget(null);
      return;
    }

    dispatch(toggleArchiveEmployee(archiveTarget.id));
    dispatch(
      appendAuditLog({
        actorId: currentUser.id,
        action: archiveTarget.isArchived
          ? 'EMPLOYEE_RESTORED'
          : 'EMPLOYEE_ARCHIVED',
        targetCollection: 'employees',
        targetId: archiveTarget.id,
        previousValue: String(archiveTarget.isArchived),
        newValue: String(!archiveTarget.isArchived),
      })
    );
    setActionBanner({
      tone: 'success',
      message: archiveTarget.isArchived
        ? `Restored ${archiveTarget.fullName}.`
        : `Archived ${archiveTarget.fullName}.`,
    });
    setArchiveTarget(null);
  };

  if (!canViewEmployees) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-slate-900">
          Access Restricted
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          You do not have <strong>Employees: View</strong> permission to access
          the employee directory or reporting hierarchy.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Employees &amp; Org Hierarchy
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {summaryMetrics.activeCount} active · {summaryMetrics.pendingCount}{' '}
            pending · {summaryMetrics.deactivatedCount} deactivated ·
            Zero-inheritance permissions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Dual View Switcher */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'table'
                  ? 'bg-white text-indigo-700 shadow-xs ring-1 ring-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutList className="h-3.5 w-3.5" />
              Directory Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'tree'
                  ? 'bg-white text-indigo-700 shadow-xs ring-1 ring-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" />
              Reporting Hierarchy
            </button>
          </div>

          {canCreateEmployees && (
            <button
              type="button"
              onClick={() => setInviteModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
            >
              <UserPlus className="h-4 w-4" />
              Invite Employee
            </button>
          )}
        </div>
      </div>

      {/* Action Feedback Banner */}
      {actionBanner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            actionBanner.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionBanner.tone === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0" />
            )}
            <span>{actionBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="rounded p-0.5 hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name, email, or designation..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {(
              ['All', 'Active', 'Pending', 'Deactivated'] as AuthStatusFilter[]
            ).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setStatusFilter(status);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  statusFilter === status
                    ? 'bg-white text-indigo-700 shadow-xs ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => {
                setShowArchived(e.target.checked);
                setPage(1);
              }}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Show Archived
          </label>
        </div>
      </div>

      {/* Main Content View */}
      {viewMode === 'tree' ? (
        <OrgHierarchyTree
          employees={filteredEmployees}
          authAccounts={authAccounts}
          reportingHierarchy={reportingHierarchy}
          now={now}
          onViewDetails={(emp) => setDetailsTarget(emp)}
          canEdit={canEditEmployees}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Designation (Metadata)</th>
                  <th className="px-4 py-3">Reporting Manager</th>
                  <th className="px-4 py-3">Auth Status</th>
                  <th className="px-4 py-3">Last Login</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {paginatedEmployees.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-12 text-center text-sm text-slate-500"
                    >
                      No employees match the current filters.
                    </td>
                  </tr>
                ) : (
                  paginatedEmployees.map((emp) => {
                    const auth = authByEmployeeId.get(emp.id) ?? null;
                    const authStatus = auth?.status ?? emp.accountStatus;
                    const expired = isActivationExpired(auth, now);
                    const supervisor = emp.supervisorEmployeeId
                      ? employeeById.get(emp.supervisorEmployeeId)
                      : undefined;
                    const isWorkspaceOwner =
                      emp.id === workspace.ownerEmployeeId;

                    return (
                      <tr
                        key={emp.id}
                        className={`transition-colors hover:bg-slate-50/70 ${
                          emp.isArchived ? 'bg-slate-50/50 opacity-75' : ''
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className="flex flex-col">
                            <div className="flex items-center gap-2">
                              <Link
                                href={`/employees/${emp.id}`}
                                className="font-semibold text-slate-900 hover:text-indigo-600"
                              >
                                {emp.fullName}
                              </Link>
                              {isWorkspaceOwner && (
                                <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                  Owner
                                </span>
                              )}
                              {emp.isArchived && (
                                <StatusBadge status="Archived" />
                              )}
                            </div>
                            <span className="text-xs text-slate-500">
                              {emp.email}
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="text-xs text-slate-700">
                            {emp.designation || '—'}
                          </div>
                          {emp.department && (
                            <div className="text-[11px] text-slate-400">
                              {emp.department}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3 text-xs text-slate-700">
                          {supervisor ? (
                            <Link
                              href={`/employees/${supervisor.id}`}
                              className="font-medium text-slate-700 hover:text-indigo-600"
                            >
                              {supervisor.fullName}
                            </Link>
                          ) : (
                            <span className="text-slate-400">Top-Level</span>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge status={authStatus} />
                            {expired && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
                                Expired
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3 text-xs text-slate-600">
                          {auth?.lastLoginAt
                            ? formatRelativeTime(
                                auth.lastLoginAt,
                                workspace.timeZone,
                                now
                              )
                            : 'Never'}
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDetailsTarget(emp)}
                              title="View Employee Details & Permissions"
                              className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50/70 px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Details
                            </button>

                            {canEditEmployees && (
                              <Link
                                href={`/employees/${emp.id}`}
                                title="Edit & Configure Employee"
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Edit
                              </Link>
                            )}

                            {canAssignManager && (
                              <button
                                type="button"
                                onClick={() => openReassignModal(emp)}
                                title="Reassign Reporting Manager"
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                              >
                                <UserCog className="h-3.5 w-3.5" />
                                Manager
                              </button>
                            )}

                            {canManageAuth && authStatus === 'Active' && (
                              <button
                                type="button"
                                disabled={isWorkspaceOwner}
                                onClick={() =>
                                  handleAuthAction(emp, 'Deactivate')
                                }
                                title={
                                  isWorkspaceOwner
                                    ? 'Workspace owner cannot be deactivated'
                                    : 'Deactivate Auth Account'
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                <ShieldOff className="h-3.5 w-3.5" />
                                Deactivate
                              </button>
                            )}

                            {canManageAuth &&
                              authStatus === 'Deactivated' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAuthAction(emp, 'Activate')
                                  }
                                  className="inline-flex items-center gap-1 rounded-md border border-emerald-200 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                                >
                                  <UserCheck className="h-3.5 w-3.5" />
                                  Reactivate
                                </button>
                              )}

                            {canManageAuth && authStatus === 'Pending' && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleAuthAction(emp, 'ResendInvite')
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-amber-200 px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-50"
                              >
                                <MailCheck className="h-3.5 w-3.5" />
                                Resend Invite
                              </button>
                            )}

                            {canArchiveEmployees && (
                              <button
                                type="button"
                                disabled={isWorkspaceOwner}
                                onClick={() => setArchiveTarget(emp)}
                                title={
                                  isWorkspaceOwner
                                    ? 'Workspace owner cannot be archived'
                                    : emp.isArchived
                                      ? 'Restore Employee'
                                      : 'Archive Employee'
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                {emp.isArchived ? (
                                  <>
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Restore
                                  </>
                                ) : (
                                  <>
                                    <Archive className="h-3.5 w-3.5" />
                                    Archive
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={safePage}
            pageSize={pageSize}
            totalItems={filteredEmployees.length}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPage(1);
            }}
          />
        </div>
      )}

      {/* Invite Employee Modal */}
      <InviteEmployeeModal
        isOpen={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        onInvited={(emp) =>
          setActionBanner({
            tone: 'success',
            message: `Invited ${emp.fullName} (${emp.email}) with Pending status and zero inherited permissions.`,
          })
        }
      />

      {/* Employee Details Popup Modal */}
      {detailsTarget && (
        <EmployeeDetailsModal
          isOpen={Boolean(detailsTarget)}
          employee={detailsTarget}
          onClose={() => setDetailsTarget(null)}
        />
      )}

      {/* Reassign Manager Modal */}
      {reassignTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
                  <UserCog className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Reassign Reporting Manager
                  </h2>
                  <p className="text-xs text-slate-500">
                    {reassignTarget.fullName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReassignTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleReassignSubmit} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  New Reporting Manager
                </label>
                <select
                  value={selectedSupervisorId}
                  onChange={(e) => setSelectedSupervisorId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="">No Reporting Manager (Top-Level)</option>
                  {employees
                    .filter((e) => !e.isArchived && e.id !== reassignTarget.id)
                    .sort((a, b) => a.fullName.localeCompare(b.fullName))
                    .map((candidate) => {
                      const createsCycle = wouldCreateHierarchyCycle(
                        reassignTarget.id,
                        candidate.id,
                        reportingHierarchy
                      );
                      return (
                        <option
                          key={candidate.id}
                          value={candidate.id}
                          disabled={createsCycle}
                        >
                          {candidate.fullName}
                          {candidate.designation
                            ? ` — ${candidate.designation}`
                            : ''}
                          {createsCycle ? ' (Would create cycle)' : ''}
                        </option>
                      );
                    })}
                </select>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Cycle protection prevents assigning a direct or indirect
                  subordinate as a reporting manager.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setReassignTarget(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Save Manager
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Soft Archive / Restore Modal */}
      <ArchiveConfirmModal
        isOpen={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleArchiveConfirm}
        entityType="Employee"
        entityName={archiveTarget?.fullName ?? ''}
        isCurrentlyArchived={Boolean(archiveTarget?.isArchived)}
      />
    </div>
  );
}
