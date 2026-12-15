'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Edit3,
  GitBranch,
  KeyRound,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserCog,
  UserX,
  Users,
} from 'lucide-react';
import {
  ALL_MODULES,
  EXPLICIT_PERMISSION_PRESETS,
  ExplicitPermissionPresetKey,
  MODULE_APPLICABLE_ACTIONS,
  sanitizeModulePermissions,
} from '@/components/employees/employeeHelpers';
import {
  ActionPermission,
  ModuleKey,
  SpecialAuthority,
  UserPermissions,
} from '@/types/crm';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  buildEmptyZeroInheritancePermissions,
  canAccessRecord,
  getDirectReportIds,
  getSubordinateIds,
  hasAction,
  hasAuthority,
  isActivationExpired,
  selectCurrentPermissions,
  selectCurrentUser,
  wouldCreateHierarchyCycle,
} from '@/store/rbac';
import {
  AuthAccountAction,
  toggleArchiveEmployee,
  updateAuthAccount,
  updateEmployeeProfile,
  updateReportingManager,
} from '@/store/slices/employeeSlice';
import { updateEmployeePermissions } from '@/store/slices/permissionSlice';
import { appendAuditLog } from '@/store/slices/crmSlice';
import { formatDateTime, formatRelativeTime } from '@/lib/formatters';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ArchiveConfirmModal } from '@/components/shared/ArchiveConfirmModal';

type DetailTab = 'overview' | 'permissions' | 'hierarchy' | 'audit';

const ALL_ACTIONS: ActionPermission[] = [
  'View',
  'Create',
  'Edit',
  'Delete',
  'Assign',
  'Export',
  'Configure',
];

const ALL_SPECIAL_AUTHORITIES: SpecialAuthority[] = [
  'Manage Employee Permissions',
  'Create Employee Accounts',
  'Manage Login Accounts',
  'Manage Reporting Hierarchy',
  'Manage Pipeline Configuration',
  'Manage Workspace Settings',
  'View Security Audit Logs',
];

function EmployeeDetailContent() {
  const params = useParams<{ id: string }>();
  const employeeId = params?.id ?? '';
  const dispatch = useAppDispatch();

  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const employees = useAppSelector((s) => s.employees.employees);
  const authAccounts = useAppSelector((s) => s.employees.authAccounts);
  const reportingHierarchy = useAppSelector(
    (s) => s.employees.reportingHierarchy
  );
  const userPermissionsMap = useAppSelector(
    (s) => s.permissions.userPermissionsMap
  );
  const auditLogs = useAppSelector((s) => s.crm.auditLogs);

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const [activeTab, setActiveTab] = useState<DetailTab>('overview');

  const employee = useMemo(
    () => employees.find((e) => e.id === employeeId) ?? null,
    [employees, employeeId]
  );

  const authAccount = useMemo(
    () => authAccounts.find((a) => a.employeeId === employeeId) ?? null,
    [authAccounts, employeeId]
  );

  const currentPermissions = useMemo(
    () =>
      userPermissionsMap[employeeId] ??
      buildEmptyZeroInheritancePermissions(employeeId),
    [userPermissionsMap, employeeId]
  );

  const canViewEmployees = hasAction(permissions, 'Employees', 'View');
  const canEditEmployeeProfile = hasAction(permissions, 'Employees', 'Edit');
  const canAccessThisEmployee = employee
    ? canAccessRecord({
        permissions,
        currentUserId: currentUser.id,
        module: 'Employees',
        ownerId: employee.id,
        assignedToId: employee.id,
        reportingHierarchy,
        employees,
      })
    : false;

  const canManagePermissions = hasAuthority(
    permissions,
    'Manage Employee Permissions'
  );
  const canManageAuth = hasAuthority(permissions, 'Manage Login Accounts');
  const canManageHierarchy = hasAuthority(
    permissions,
    'Manage Reporting Hierarchy'
  );
  const canArchiveEmployee = hasAction(permissions, 'Employees', 'Delete');

  // Local editable permission draft
  const [draftPermsOverride, setDraftPermsOverride] =
    useState<UserPermissions | null>(null);
  const draftPerms =
    draftPermsOverride && draftPermsOverride.employeeId === employeeId
      ? draftPermsOverride
      : currentPermissions;
  const isDirty =
    draftPermsOverride !== null && draftPermsOverride.employeeId === employeeId;

  // Profile edit state
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    department: '',
    designation: '',
  });

  const [managerOverride, setManagerOverride] = useState<{
    employeeId: string;
    value: string;
  } | null>(null);
  const selectedManagerId =
    managerOverride && managerOverride.employeeId === employeeId
      ? managerOverride.value
      : (employee?.supervisorEmployeeId ?? '');

  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
  };

  // Hierarchy computations
  const activeHierarchyRecord = useMemo(
    () => reportingHierarchy.find((h) => h.employeeId === employeeId) ?? null,
    [reportingHierarchy, employeeId]
  );

  const currentSupervisor = useMemo(() => {
    const supId =
      activeHierarchyRecord?.supervisorEmployeeId ??
      employee?.supervisorEmployeeId;
    if (!supId) return null;
    return employees.find((e) => e.id === supId) ?? null;
  }, [activeHierarchyRecord, employee?.supervisorEmployeeId, employees]);

  const directReportIds = useMemo(
    () =>
      employee
        ? getDirectReportIds(employee.id, reportingHierarchy, employees)
        : [],
    [employee, reportingHierarchy, employees]
  );

  const subordinateIds = useMemo(
    () =>
      employee
        ? getSubordinateIds(employee.id, reportingHierarchy, employees)
        : [],
    [employee, reportingHierarchy, employees]
  );

  const directReports = useMemo(
    () => employees.filter((e) => directReportIds.includes(e.id)),
    [employees, directReportIds]
  );

  const indirectSubordinates = useMemo(() => {
    const directSet = new Set(directReportIds);
    return employees.filter(
      (e) => subordinateIds.includes(e.id) && !directSet.has(e.id)
    );
  }, [employees, directReportIds, subordinateIds]);

  const candidateManagers = useMemo(() => {
    return employees
      .filter((e) => e.id !== employeeId && !e.isArchived)
      .map((candidate) => ({
        employee: candidate,
        createsCycle: wouldCreateHierarchyCycle(
          employeeId,
          candidate.id,
          reportingHierarchy
        ),
      }));
  }, [employees, employeeId, reportingHierarchy]);

  const selectedManagerCreatesCycle = useMemo(() => {
    if (!selectedManagerId) return false;
    return wouldCreateHierarchyCycle(
      employeeId,
      selectedManagerId,
      reportingHierarchy
    );
  }, [employeeId, selectedManagerId, reportingHierarchy]);

  const employeeAuditLogs = useMemo(() => {
    return auditLogs
      .filter(
        (log) =>
          log.targetId === employeeId ||
          (authAccount && log.targetId === authAccount.id)
      )
      .slice(0, 15);
  }, [auditLogs, employeeId, authAccount]);

  const activationExpired = isActivationExpired(authAccount, now);

  // Profile Edit handlers
  const handleStartEditProfile = () => {
    if (!employee) return;
    setProfileForm({
      fullName: employee.fullName,
      email: employee.email,
      phone: employee.phone ?? '',
      department: employee.department ?? '',
      designation: employee.designation ?? '',
    });
    setIsEditingProfile(true);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee || !canEditEmployeeProfile) return;

    const trimmedName = profileForm.fullName.trim();
    const normalizedEmail = profileForm.email.trim().toLowerCase();
    if (!trimmedName || !normalizedEmail) {
      showFeedback('error', 'Full name and email are required.');
      return;
    }

    const isOwnerTarget = employee.id === workspace.ownerEmployeeId;
    if (isOwnerTarget && normalizedEmail !== employee.email.toLowerCase()) {
      showFeedback(
        'error',
        'Workspace Owner primary email cannot be reassigned.'
      );
      return;
    }

    const emailConflict = employees.some(
      (emp) =>
        emp.id !== employee.id && emp.email.toLowerCase() === normalizedEmail
    );
    if (emailConflict) {
      showFeedback('error', `Email "${normalizedEmail}" is already in use.`);
      return;
    }

    dispatch(
      updateEmployeeProfile({
        employeeId: employee.id,
        updates: {
          fullName: trimmedName,
          email: normalizedEmail,
          phone: profileForm.phone,
          department: profileForm.department,
          designation: profileForm.designation,
        },
      })
    );
    dispatch(
      appendAuditLog({
        actorId: currentUser.id,
        action: 'EMPLOYEE_PROFILE_UPDATED',
        targetCollection: 'employees',
        targetId: employee.id,
        newValue: `${trimmedName} (${normalizedEmail})`,
      })
    );
    setIsEditingProfile(false);
    showFeedback('success', 'Employee profile updated.');
  };

  // Permission matrix handlers
  const handleToggleAction = (mod: ModuleKey, action: ActionPermission) => {
    if (!canManagePermissions || draftPerms.isWorkspaceOwner) return;
    if (!MODULE_APPLICABLE_ACTIONS[mod].includes(action)) return;
    setDraftPermsOverride((prev) => {
      const base =
        prev && prev.employeeId === employeeId ? prev : currentPermissions;
      const rule = base.modulePermissions[mod] ?? {
        actions: [],
        scope: 'OwnRecords',
      };
      const exists = rule.actions.includes(action);
      const nextActions = exists
        ? rule.actions.filter((a) => a !== action)
        : [...rule.actions, action];
      return {
        ...base,
        modulePermissions: {
          ...base.modulePermissions,
          [mod]: {
            ...rule,
            actions: nextActions,
          },
        },
      };
    });
  };

  const handleToggleAuthority = (authority: SpecialAuthority) => {
    if (!canManagePermissions || draftPerms.isWorkspaceOwner) return;
    setDraftPermsOverride((prev) => {
      const base =
        prev && prev.employeeId === employeeId ? prev : currentPermissions;
      const exists = base.specialAuthorities.includes(authority);
      return {
        ...base,
        specialAuthorities: exists
          ? base.specialAuthorities.filter((a) => a !== authority)
          : [...base.specialAuthorities, authority],
      };
    });
  };

  const handleApplyPreset = (presetKey: ExplicitPermissionPresetKey) => {
    if (!canManagePermissions || draftPerms.isWorkspaceOwner) return;
    const preset = EXPLICIT_PERMISSION_PRESETS[presetKey];
    const nextPerms = sanitizeModulePermissions(preset.build(employeeId));
    dispatch(updateEmployeePermissions({ employeeId, nextPerms }));
    dispatch(
      appendAuditLog({
        actorId: currentUser.id,
        action: 'PERMISSIONS_UPDATED',
        targetCollection: 'user_permissions',
        targetId: employeeId,
        newValue: `Applied preset: ${preset.label}`,
      })
    );
    setDraftPermsOverride(null);
    showFeedback(
      'success',
      `Applied "${preset.label}" and saved explicit permissions.`
    );
  };

  const handleSavePermissions = () => {
    if (!canManagePermissions || draftPerms.isWorkspaceOwner) return;
    const cleanedPerms = sanitizeModulePermissions(draftPerms);
    dispatch(
      updateEmployeePermissions({ employeeId, nextPerms: cleanedPerms })
    );
    dispatch(
      appendAuditLog({
        actorId: currentUser.id,
        action: 'PERMISSIONS_UPDATED',
        targetCollection: 'user_permissions',
        targetId: employeeId,
        newValue: 'Updated explicit zero-inheritance permissions',
      })
    );
    setDraftPermsOverride(null);
    showFeedback(
      'success',
      'Zero-inheritance permissions saved. Switching to this employee will immediately reflect these rules.'
    );
  };

  const handleAuthAction = (action: AuthAccountAction) => {
    if (!canManageAuth || !employee) return;
    if (action === 'Deactivate' && employee.id === workspace.ownerEmployeeId) {
      showFeedback('error', 'Workspace Owner cannot be deactivated.');
      return;
    }
    const nowMs = Date.now();
    dispatch(
      updateAuthAccount({
        employeeId: employee.id,
        action,
        nowMs,
        nowIso: new Date(nowMs).toISOString(),
      })
    );
    dispatch(
      appendAuditLog({
        actorId: currentUser.id,
        action: `AUTH_${action.toUpperCase()}`,
        targetCollection: 'auth_accounts',
        targetId: authAccount?.id ?? employee.id,
        newValue: `${employee.fullName} (${employee.email})`,
      })
    );
    const labels: Record<AuthAccountAction, string> = {
      Activate: 'Auth account activated.',
      Deactivate: 'Auth account deactivated.',
      ResetFailedAttempts: 'Failed login attempts reset to 0.',
      ResendInvite: 'Invitation resent with a fresh 48h activation window.',
    };
    showFeedback('success', labels[action]);
  };

  const handleSaveManager = () => {
    if (!canManageHierarchy || !employee) return;
    if (selectedManagerCreatesCycle) {
      showFeedback(
        'error',
        'Cannot assign this reporting manager because it would create a hierarchy cycle.'
      );
      return;
    }
    dispatch(
      updateReportingManager({
        employeeId: employee.id,
        newSupervisorId: selectedManagerId || undefined,
        updatedBy: currentUser.id,
      })
    );
    dispatch(
      appendAuditLog({
        actorId: currentUser.id,
        action: 'HIERARCHY_UPDATED',
        targetCollection: 'reporting_hierarchies',
        targetId: employee.id,
        newValue: selectedManagerId || 'Top-Level (None)',
      })
    );
    setManagerOverride(null);
    showFeedback('success', 'Reporting line manager updated.');
  };

  const handleConfirmArchive = () => {
    if (!employee) return;
    if (employee.id === workspace.ownerEmployeeId) {
      showFeedback('error', 'Workspace Owner cannot be archived.');
      setArchiveModalOpen(false);
      return;
    }
    dispatch(toggleArchiveEmployee(employee.id));
    dispatch(
      appendAuditLog({
        actorId: currentUser.id,
        action: employee.isArchived ? 'EMPLOYEE_RESTORED' : 'EMPLOYEE_ARCHIVED',
        targetCollection: 'employees',
        targetId: employee.id,
        previousValue: String(employee.isArchived),
        newValue: String(!employee.isArchived),
      })
    );
    showFeedback(
      'success',
      employee.isArchived
        ? 'Employee restored to active directory.'
        : 'Employee soft-archived.'
    );
    setArchiveModalOpen(false);
  };

  // Gate 1: Module View permission
  if (!canViewEmployees) {
    return (
      <div className="mx-auto max-w-3xl py-12">
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">
            Access Restricted
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            You do not have <span className="font-semibold">Employees: View</span>{' '}
            permission to inspect employee profiles.
          </p>
          <Link
            href="/dashboard"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  // Gate 2: Not found
  if (!employee) {
    return (
      <div className="mx-auto max-w-3xl py-12">
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <Users className="mx-auto h-10 w-10 text-slate-400" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">
            Employee Not Found
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            No employee record matches ID{' '}
            <code className="font-mono">{employeeId}</code>.
          </p>
          <Link
            href="/employees"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Employees
          </Link>
        </div>
      </div>
    );
  }

  // Gate 3: Record-level access enforcement
  if (!canAccessThisEmployee) {
    return (
      <div className="mx-auto max-w-3xl py-12">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
          <Lock className="mx-auto h-10 w-10 text-amber-600" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">
            Access Restricted
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Your current access level does not grant permission to view{' '}
            <span className="font-semibold">{employee.fullName}</span>.
          </p>
          <Link
            href="/employees"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Employees
          </Link>
        </div>
      </div>
    );
  }

  const isOwnerEmployee = employee.id === workspace.ownerEmployeeId;

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/employees"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Directory
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">
                {employee.fullName}
              </h1>
              <StatusBadge
                status={authAccount?.status ?? employee.accountStatus}
              />
              {employee.isArchived && <StatusBadge status="Archived" />}
              {isOwnerEmployee && (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200">
                  <ShieldCheck className="h-3 w-3" />
                  Workspace Owner
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Employee ID: <span className="font-mono">{employee.id}</span> ·{' '}
              {employee.designation || 'No designation'}
            </p>
          </div>
        </div>

        {canArchiveEmployee && !isOwnerEmployee && (
          <button
            type="button"
            onClick={() => setArchiveModalOpen(true)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              employee.isArchived
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                : 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
            }`}
          >
            {employee.isArchived ? (
              <>
                <RotateCcw className="h-3.5 w-3.5" />
                Restore Employee
              </>
            ) : (
              <>
                <Archive className="h-3.5 w-3.5" />
                Archive Employee
              </>
            )}
          </button>
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="ml-4 text-xs font-semibold underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Clean Tab Switcher */}
      <div className="border-b border-slate-200">
        <nav className="-mb-px flex flex-wrap gap-4" aria-label="Employee tabs">
          {(
            [
              { key: 'overview', label: 'Profile & Auth' },
              { key: 'permissions', label: 'Permissions & Authorities' },
              { key: 'hierarchy', label: 'Reporting Line' },
              {
                key: 'audit',
                label: `Audit Trail (${employeeAuditLogs.length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`border-b-2 px-1 py-2.5 text-sm font-medium transition-colors ${
                activeTab === tab.key
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab 1: Profile & Decoupled AuthAccount */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Employee Profile Card */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
                  <UserCog className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Employee Profile
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Directory identity record (
                    <code className="font-mono">employees</code>)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge
                  status={employee.isArchived ? 'Archived' : 'Active'}
                  tone={employee.isArchived ? 'slate' : 'emerald'}
                />
                {canEditEmployeeProfile && !isEditingProfile && (
                  <button
                    type="button"
                    onClick={handleStartEditProfile}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3 w-3" />
                    Edit
                  </button>
                )}
              </div>
            </div>

            {isEditingProfile ? (
              <form onSubmit={handleSaveProfile} className="mt-4 space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={profileForm.fullName}
                      onChange={(e) =>
                        setProfileForm((p) => ({
                          ...p,
                          fullName: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Email
                    </label>
                    <input
                      type="email"
                      required
                      disabled={isOwnerEmployee}
                      value={profileForm.email}
                      onChange={(e) =>
                        setProfileForm((p) => ({ ...p, email: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-indigo-500 disabled:bg-slate-100 disabled:text-slate-500"
                    />
                    {isOwnerEmployee && (
                      <p className="mt-1 text-[11px] text-slate-400">
                        Owner email cannot be reassigned.
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Phone
                    </label>
                    <input
                      type="tel"
                      value={profileForm.phone}
                      onChange={(e) =>
                        setProfileForm((p) => ({ ...p, phone: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Department
                    </label>
                    <input
                      type="text"
                      value={profileForm.department}
                      onChange={(e) =>
                        setProfileForm((p) => ({
                          ...p,
                          department: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Designation (Metadata)
                    </label>
                    <input
                      type="text"
                      value={profileForm.designation}
                      onChange={(e) =>
                        setProfileForm((p) => ({
                          ...p,
                          designation: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingProfile(false)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    Save Profile
                  </button>
                </div>
              </form>
            ) : (
              <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Full Name
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-900">
                    {employee.fullName}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Archive Status
                  </dt>
                  <dd className="mt-1 text-sm text-slate-700">
                    {employee.isArchived
                      ? 'Archived (Soft Deleted)'
                      : 'Active Record'}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Email Address
                  </dt>
                  <dd className="mt-1 flex items-center gap-1.5 text-sm text-slate-700">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    <span>{employee.email}</span>
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Phone
                  </dt>
                  <dd className="mt-1 flex items-center gap-1.5 text-sm text-slate-700">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    <span>{employee.phone || '—'}</span>
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Department
                  </dt>
                  <dd className="mt-1 text-sm text-slate-700">
                    {employee.department || '—'}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Created At
                  </dt>
                  <dd className="mt-1 text-sm text-slate-700">
                    {formatDateTime(employee.createdAt, workspace.timeZone)}
                  </dd>
                </div>

                <div className="sm:col-span-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                      Designation
                    </dt>
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                      Metadata Only — Zero Permissions
                    </span>
                  </div>
                  <dd className="mt-1 text-sm font-medium text-slate-900">
                    {employee.designation || 'Unassigned'}
                  </dd>
                </div>
              </dl>
            )}
          </section>

          {/* Decoupled AuthAccount Panel */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Decoupled AuthAccount
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Credential &amp; login lifecycle (
                    <code className="font-mono">auth_accounts</code>)
                  </p>
                </div>
              </div>
              {authAccount ? (
                <StatusBadge status={authAccount.status} />
              ) : (
                <StatusBadge status="Missing" tone="rose" />
              )}
            </div>

            {authAccount ? (
              <div className="mt-4 space-y-4">
                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Auth Status
                    </dt>
                    <dd className="mt-1 flex items-center gap-2">
                      <StatusBadge status={authAccount.status} />
                      <span className="font-mono text-xs text-slate-500">
                        {authAccount.id}
                      </span>
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Failed Login Attempts
                    </dt>
                    <dd className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <span>{authAccount.failedLoginAttempts}</span>
                      {authAccount.failedLoginAttempts >= 3 && (
                        <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">
                          Elevated Failures
                        </span>
                      )}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Last Login
                    </dt>
                    <dd className="mt-1 text-sm text-slate-700">
                      {authAccount.lastLoginAt ? (
                        <div>
                          <span className="font-medium text-slate-900">
                            {formatRelativeTime(
                              authAccount.lastLoginAt,
                              workspace.timeZone,
                              now
                            )}
                          </span>
                          <div className="text-[11px] text-slate-500">
                            {formatDateTime(
                              authAccount.lastLoginAt,
                              workspace.timeZone
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">Never signed in</span>
                      )}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      48h Activation Window
                    </dt>
                    <dd className="mt-1 text-sm text-slate-700">
                      {authAccount.status === 'Pending' &&
                      authAccount.activationExpiresAt ? (
                        <div>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                              activationExpired
                                ? 'bg-rose-50 text-rose-700 ring-rose-200'
                                : 'bg-amber-50 text-amber-800 ring-amber-200'
                            }`}
                          >
                            <Clock className="h-3 w-3" />
                            {activationExpired
                              ? 'Expired (48h TTL elapsed)'
                              : 'Pending Activation'}
                          </span>
                          <div className="mt-1 text-[11px] text-slate-500">
                            Expires:{' '}
                            {formatDateTime(
                              authAccount.activationExpiresAt,
                              workspace.timeZone
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">
                          {authAccount.status === 'Active'
                            ? 'Activated'
                            : 'No pending invite'}
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>

                {/* Auth Lifecycle Action Buttons */}
                <div className="border-t border-slate-100 pt-4">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Credential Lifecycle Actions
                  </p>
                  {canManageAuth ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={authAccount.status === 'Active'}
                        onClick={() => handleAuthAction('Activate')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        Activate
                      </button>

                      <button
                        type="button"
                        disabled={
                          authAccount.status === 'Deactivated' || isOwnerEmployee
                        }
                        onClick={() => handleAuthAction('Deactivate')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <UserX className="h-3.5 w-3.5" />
                        Deactivate
                      </button>

                      <button
                        type="button"
                        disabled={authAccount.failedLoginAttempts === 0}
                        onClick={() => handleAuthAction('ResetFailedAttempts')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset Failed Attempts
                      </button>

                      <button
                        type="button"
                        onClick={() => handleAuthAction('ResendInvite')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Resend Invite
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Requires <span className="font-semibold">Manage Login Accounts</span>{' '}
                      authority to modify login credentials.
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-500">
                No decoupled AuthAccount found for this employee.
              </p>
            )}
          </section>
        </div>
      )}

      {/* Tab 2: Interactive Zero-Inheritance Permission Matrix (No Visibility Scope UI) */}
      {activeTab === 'permissions' && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Zero-Inheritance Permission Matrix
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Explicit per-module action permissions for{' '}
                <span className="font-semibold text-slate-700">
                  {employee.fullName}
                </span>
                .
              </p>
            </div>

            {canManagePermissions && !draftPerms.isWorkspaceOwner && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleApplyPreset('INSIDE_SALES')}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Inside Sales Template
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('SALES_MANAGER')}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Sales Manager Template
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('REVOKE_ALL')}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  Revoke All
                </button>
                <button
                  type="button"
                  disabled={!isDirty}
                  onClick={handleSavePermissions}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Save className="h-3.5 w-3.5" />
                  {isDirty ? 'Save Permissions' : 'Saved'}
                </button>
              </div>
            )}
          </div>

          {/* Zero-Inheritance Policy Banner */}
          <div className="mt-4 flex items-start gap-3 rounded-lg border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs text-indigo-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
            <div>
              <p className="font-semibold">
                Strict Zero-Inheritance Policy (Rev. 4)
              </p>
              <p className="mt-0.5 text-indigo-800">
                Permissions are never inherited from job titles, designations, or
                reporting hierarchy. Every module action must be explicitly
                granted below.
              </p>
            </div>
          </div>

          {draftPerms.isWorkspaceOwner && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Workspace Owner has full unrestricted access across all 10
                modules and special authorities.
              </span>
            </div>
          )}

          {!canManagePermissions && !draftPerms.isWorkspaceOwner && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              <Lock className="h-4 w-4 shrink-0 text-slate-400" />
              <span>
                Read-only view. Editing requires{' '}
                <span className="font-semibold">
                  Manage Employee Permissions
                </span>{' '}
                authority.
              </span>
            </div>
          )}

          {/* Matrix Table */}
          <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 font-semibold text-slate-700">
                    Module
                  </th>
                  {ALL_ACTIONS.map((action) => (
                    <th
                      key={action}
                      className="px-2.5 py-3 text-center font-semibold text-slate-700"
                    >
                      {action}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {ALL_MODULES.map((mod) => {
                  const rule = draftPerms.modulePermissions[mod] ?? {
                    actions: [],
                    scope: 'OwnRecords',
                  };
                  const isReadOnly =
                    !canManagePermissions || draftPerms.isWorkspaceOwner;

                  return (
                    <tr key={mod} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {mod}
                      </td>
                      {ALL_ACTIONS.map((action) => {
                        const isApplicable =
                          MODULE_APPLICABLE_ACTIONS[mod].includes(action);
                        if (!isApplicable) {
                          return (
                            <td key={action} className="px-2.5 py-3 text-center">
                              <span
                                aria-label="Not applicable"
                                className="select-none text-slate-300"
                              >
                                —
                              </span>
                            </td>
                          );
                        }
                        const checked =
                          draftPerms.isWorkspaceOwner ||
                          rule.actions.includes(action);
                        return (
                          <td key={action} className="px-2.5 py-3 text-center">
                            <input
                              type="checkbox"
                              aria-label={`${mod} ${action}`}
                              checked={checked}
                              disabled={isReadOnly}
                              onChange={() => handleToggleAction(mod, action)}
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Special Authorities */}
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Special Authorities
            </h3>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {ALL_SPECIAL_AUTHORITIES.map((authority) => {
                const enabled =
                  draftPerms.isWorkspaceOwner ||
                  draftPerms.specialAuthorities.includes(authority);
                const isReadOnly =
                  !canManagePermissions || draftPerms.isWorkspaceOwner;

                return (
                  <label
                    key={authority}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      enabled
                        ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                        : 'border-slate-200 bg-white text-slate-600'
                    } ${
                      isReadOnly
                        ? 'cursor-not-allowed opacity-75'
                        : 'cursor-pointer hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={enabled}
                      disabled={isReadOnly}
                      onChange={() => handleToggleAuthority(authority)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>{authority}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Tab 3: Reporting Line Manager & Subordinate Hierarchy */}
      {activeTab === 'hierarchy' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-50 text-purple-700">
                <GitBranch className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Reporting Line Manager
                </h2>
                <p className="text-[11px] text-slate-500">
                  Explicit edge in{' '}
                  <code className="font-mono">reporting_hierarchies</code> with
                  cycle protection
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-4">
              <div className="rounded-lg bg-slate-50 p-3 text-xs">
                <span className="font-semibold text-slate-500">
                  Current Manager:{' '}
                </span>
                {currentSupervisor ? (
                  <Link
                    href={`/employees/${currentSupervisor.id}`}
                    className="font-semibold text-indigo-600 hover:underline"
                  >
                    {currentSupervisor.fullName}
                  </Link>
                ) : (
                  <span className="font-medium text-slate-700">
                    None (Top-level / Workspace Root)
                  </span>
                )}
                {activeHierarchyRecord?.effectiveFrom && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Effective from{' '}
                    {formatDateTime(
                      activeHierarchyRecord.effectiveFrom,
                      workspace.timeZone
                    )}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reporting-manager-select"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Assign Reporting Manager
                </label>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <select
                    id="reporting-manager-select"
                    value={selectedManagerId}
                    disabled={!canManageHierarchy}
                    onChange={(e) =>
                      setManagerOverride({
                        employeeId,
                        value: e.target.value,
                      })
                    }
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100"
                  >
                    <option value="">No Manager (Top-level)</option>
                    {candidateManagers.map(({ employee: mgr, createsCycle }) => (
                      <option
                        key={mgr.id}
                        value={mgr.id}
                        disabled={createsCycle}
                      >
                        {mgr.fullName}
                        {mgr.designation ? ` — ${mgr.designation}` : ''}
                        {createsCycle ? ' (Blocked: would create cycle)' : ''}
                      </option>
                    ))}
                  </select>

                  {canManageHierarchy && (
                    <button
                      type="button"
                      disabled={
                        selectedManagerCreatesCycle ||
                        selectedManagerId ===
                          (employee.supervisorEmployeeId ?? '')
                      }
                      onClick={handleSaveManager}
                      className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Update Manager
                    </button>
                  )}
                </div>

                {selectedManagerCreatesCycle && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-rose-600">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Cycle detected: selecting this manager would create a
                    circular reporting loop.
                  </p>
                )}
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Direct Reports &amp; Subordinate Hierarchy
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {directReports.length} direct · {subordinateIds.length}{' '}
                    total subordinates
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Direct Reports ({directReports.length})
                </h3>
                {directReports.length === 0 ? (
                  <p className="mt-1.5 text-xs text-slate-500">
                    No direct reports assigned.
                  </p>
                ) : (
                  <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {directReports.map((sub) => (
                      <li
                        key={sub.id}
                        className="flex items-center justify-between px-3 py-2 text-xs"
                      >
                        <div>
                          <Link
                            href={`/employees/${sub.id}`}
                            className="font-semibold text-indigo-600 hover:underline"
                          >
                            {sub.fullName}
                          </Link>
                          <p className="text-[11px] text-slate-500">
                            {sub.designation || 'No designation'} (metadata)
                          </p>
                        </div>
                        <StatusBadge status={sub.accountStatus} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Indirect Subordinates ({indirectSubordinates.length})
                </h3>
                {indirectSubordinates.length === 0 ? (
                  <p className="mt-1.5 text-xs text-slate-500">
                    No multi-level indirect subordinates.
                  </p>
                ) : (
                  <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {indirectSubordinates.map((sub) => (
                      <li
                        key={sub.id}
                        className="flex items-center justify-between px-3 py-2 text-xs"
                      >
                        <div>
                          <Link
                            href={`/employees/${sub.id}`}
                            className="font-semibold text-indigo-600 hover:underline"
                          >
                            {sub.fullName}
                          </Link>
                          <p className="text-[11px] text-slate-500">
                            {sub.designation || 'No designation'} (metadata)
                          </p>
                        </div>
                        <StatusBadge status={sub.accountStatus} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Tab 4: Recent Security & Permission Audit Trail */}
      {activeTab === 'audit' && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">
            Recent Security &amp; Lifecycle Audit Logs
          </h2>
          {employeeAuditLogs.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">
              No security audit events recorded for this employee yet.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {employeeAuditLogs.map((log) => (
                <li
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-slate-800">
                      {log.action}
                    </span>
                    {log.newValue && (
                      <span className="ml-2 text-slate-600">
                        {log.newValue}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {formatRelativeTime(log.createdAt, workspace.timeZone, now)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <ArchiveConfirmModal
        isOpen={archiveModalOpen}
        onClose={() => setArchiveModalOpen(false)}
        onConfirm={handleConfirmArchive}
        entityType="Employee"
        entityName={employee.fullName}
        isCurrentlyArchived={employee.isArchived}
      />
    </div>
  );
}

export default function EmployeeDetailPage() {
  return (
    <Suspense
      fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}
    >
      <EmployeeDetailContent />
    </Suspense>
  );
}
