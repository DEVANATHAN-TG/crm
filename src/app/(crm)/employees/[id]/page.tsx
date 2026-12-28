'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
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
  ALL_PERMISSION_ACTIONS,
  buildFullCustomPermissions,
  MODULE_APPLICABLE_ACTIONS,
  sanitizeModulePermissions,
} from '@/components/employees/employeeHelpers';
import {
  ActionPermission,
  AuthAccount,
  Employee,
  ModuleKey,
  ModulePermissionRule,
  ReportingHierarchy,
  UserPermissions,
  VisibilityScope,
} from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import { auditApi, AuditExplorerEventDto } from '@/lib/api/audit';
import {
  buildEmptyZeroInheritancePermissions,
  getDirectReportIds,
  getScope,
  getSubordinateIds,
  hasAction,
  hasAuthority,
  isActivationExpired,
  selectCurrentPermissions,
  VISIBILITY_SCOPE_LABELS,
  VISIBILITY_SCOPE_ORDER,
  wouldCreateHierarchyCycle,
} from '@/store/rbac';
import {
  employeesApi,
  flattenHierarchyNodes,
  mapDetailToFrontend,
} from '@/lib/api/employees';
import { ApiError } from '@/lib/api/client';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { formatDateTime, formatRelativeTime } from '@/lib/formatters';
import { StatusDot, Button } from '@/components/ui';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ArchiveConfirmModal } from '@/components/shared/ArchiveConfirmModal';
import { Modal } from '@/components/shared/Modal';

type DetailTab = 'overview' | 'permissions' | 'hierarchy' | 'audit';
type AuthAccountAction =
  | 'Activate'
  | 'Deactivate'
  | 'ResetFailedAttempts'
  | 'ResendInvite'
  | 'ResetLogin';

const BACKEND_ALLOWED_ACTIONS: readonly ActionPermission[] = [
  'View',
  'Create',
  'Edit',
  'Delete',
  'Assign',
  'Export',
  'Configure',
];

function EmployeeDetailContent() {
  const params = useParams<{ id: string }>();
  const employeeId = params?.id ?? '';

  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);
  const [employeeAuditLogs, setEmployeeAuditLogs] = useState<
    AuditExplorerEventDto[]
  >([]);

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [authAccount, setAuthAccount] = useState<AuthAccount | null>(null);
  const [currentPermissions, setCurrentPermissions] = useState<UserPermissions>(() =>
    buildEmptyZeroInheritancePermissions(employeeId)
  );
  const [employeeVersion, setEmployeeVersion] = useState(0);
  const [isOwnerTargetFlag, setIsOwnerTargetFlag] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isForbiddenError, setIsForbiddenError] = useState(false);
  const [isScopeForbidden, setIsScopeForbidden] = useState(false);
  const [canViewTargetPermissions, setCanViewTargetPermissions] = useState(false);
  const [versionConflict, setVersionConflict] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const [hierarchyEmployees, setHierarchyEmployees] = useState<Employee[]>([]);
  const [reportingHierarchy, setReportingHierarchy] = useState<ReportingHierarchy[]>([]);
  const { employees: employeeOptions, reload: reloadOptions } = useEmployeeOptions();

  const canViewEmployees = hasAction(permissions, 'Employees', 'View');
  const canEditEmployeeProfile = hasAction(permissions, 'Employees', 'Edit');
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

  const loadEmployeeDetail = useCallback(() => {
    setIsLoading(true);
    setLoadError(null);
    setIsForbiddenError(false);
    setIsScopeForbidden(false);
    setVersionConflict(false);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!employeeId || !canViewEmployees) return;

    let active = true;
    Promise.all([
      employeesApi.getEmployee(employeeId),
      employeesApi.getHierarchy().catch(() => ({ nodes: [] })),
    ])
      .then(async ([detailDto, hierarchyRes]) => {
        if (!active) return;

        const mapped = mapDetailToFrontend(detailDto);
        setEmployee(mapped.employee);
        setAuthAccount(mapped.authAccount);
        setEmployeeVersion(mapped.version);
        setIsOwnerTargetFlag(mapped.isWorkspaceOwner);
        setLoadError(null);
        setIsForbiddenError(false);
        setIsScopeForbidden(false);

        if (mapped.permissions) {
          setCurrentPermissions(mapped.permissions);
          setCanViewTargetPermissions(true);
        } else if (canManagePermissions) {
          try {
            const perms = await employeesApi.getPermissions(employeeId);
            if (active) {
              setCurrentPermissions(perms);
              setCanViewTargetPermissions(true);
            }
          } catch {
            if (active) {
              setCurrentPermissions(buildEmptyZeroInheritancePermissions(employeeId));
              setCanViewTargetPermissions(false);
            }
          }
        } else {
          setCurrentPermissions(buildEmptyZeroInheritancePermissions(employeeId));
          setCanViewTargetPermissions(false);
        }

        const flat = flattenHierarchyNodes(hierarchyRes.nodes);
        if (active) {
          setHierarchyEmployees(flat.employees);
          setReportingHierarchy(flat.reportingHierarchy);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          if (err.status === 403 && err.code === 'FORBIDDEN_SCOPE') {
            setEmployee(null);
            setIsScopeForbidden(true);
          } else if (err.status === 403) {
            setEmployee(null);
            setIsForbiddenError(true);
          } else if (err.status === 404) {
            setEmployee(null);
          } else {
            setLoadError(err.message);
          }
        } else {
          setLoadError('Failed to load employee profile.');
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [employeeId, canViewEmployees, canManagePermissions, reloadTick]);

  const employees = useMemo(
    () => (hierarchyEmployees.length > 0 ? hierarchyEmployees : employeeOptions),
    [hierarchyEmployees, employeeOptions]
  );

  const canAccessThisEmployee =
    Boolean(employee) && !isForbiddenError && !isScopeForbidden;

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
  const [linkDialog, setLinkDialog] = useState<{
    title: string;
    url: string;
    expiresAt: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [matrixError, setMatrixError] = useState<string | null>(null);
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

  const canReadEmployeeAudit =
    hasAuthority(permissions, 'View Security Audit Logs') &&
    hasAction(permissions, 'Employees', 'View');

  useEffect(() => {
    if (!employeeId || !canReadEmployeeAudit) return;
    let active = true;
    auditApi
      .getExplorer('Employee', employeeId)
      .then((res) => {
        if (active) setEmployeeAuditLogs(res.events.slice(0, 15));
      })
      .catch(() => {
        if (active) setEmployeeAuditLogs([]);
      });
    return () => {
      active = false;
    };
  }, [employeeId, canReadEmployeeAudit]);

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

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee || !canEditEmployeeProfile) return;

    const trimmedName = profileForm.fullName.trim();
    const normalizedEmail = profileForm.email.trim().toLowerCase();
    if (!trimmedName || !normalizedEmail) {
      showFeedback('error', 'Full name and email are required.');
      return;
    }

    setVersionConflict(false);
    try {
      await employeesApi.updateEmployee(employee.id, {
        fullName: trimmedName,
        email: normalizedEmail,
        phone: profileForm.phone.trim() || null,
        department: profileForm.department.trim() || null,
        designation: profileForm.designation.trim() || null,
        expectedVersion: employeeVersion,
      });
      setIsEditingProfile(false);
      showFeedback('success', 'Employee profile updated.');
      loadEmployeeDetail();
      reloadOptions();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409 && err.code === 'VERSION_CONFLICT') {
          setVersionConflict(true);
          showFeedback(
            'error',
            'This record was changed by someone else. Reload and try again'
          );
        } else {
          showFeedback('error', err.message);
        }
      } else {
        showFeedback('error', 'Failed to update employee profile.');
      }
    }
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

  const handleScopeChange = (mod: ModuleKey, nextScope: VisibilityScope) => {
    if (!canManagePermissions || draftPerms.isWorkspaceOwner) return;
    setMatrixError(null);
    setDraftPermsOverride((prev) => {
      const base =
        prev && prev.employeeId === employeeId ? prev : currentPermissions;
      const rule = base.modulePermissions[mod] ?? {
        actions: [],
        scope: 'OwnRecords',
      };
      return {
        ...base,
        modulePermissions: {
          ...base.modulePermissions,
          [mod]: {
            ...rule,
            scope: nextScope,
          },
        },
      };
    });
  };

  const handleGrantAll = () => {
    if (!canManagePermissions || draftPerms.isWorkspaceOwner) return;
    setMatrixError(null);
    setDraftPermsOverride(buildFullCustomPermissions(employeeId));
  };

  const handleRevokeAll = () => {
    if (!canManagePermissions || draftPerms.isWorkspaceOwner) return;
    setMatrixError(null);
    setDraftPermsOverride(buildEmptyZeroInheritancePermissions(employeeId));
  };

  const handleSavePermissions = async () => {
    if (!canManagePermissions || draftPerms.isWorkspaceOwner) return;
    setMatrixError(null);
    const cleanedPerms = sanitizeModulePermissions(draftPerms);
    const backendModulePerms = ALL_MODULES.reduce<
      Record<ModuleKey, ModulePermissionRule>
    >(
      (acc, mod) => {
        const rule = cleanedPerms.modulePermissions[mod];
        acc[mod] = {
          actions: rule.actions.filter((a) =>
            BACKEND_ALLOWED_ACTIONS.includes(a)
          ),
          scope: rule.scope,
        };
        return acc;
      },
      {} as Record<ModuleKey, ModulePermissionRule>
    );

    try {
      const updated = await employeesApi.updatePermissions(employeeId, {
        modulePermissions: backendModulePerms,
        specialAuthorities: cleanedPerms.specialAuthorities,
      });
      setCurrentPermissions(updated);
      setDraftPermsOverride(null);
      showFeedback(
        'success',
        'Zero-inheritance permissions saved successfully.'
      );
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : 'Failed to save permissions.';
      setMatrixError(message);
      showFeedback('error', message);
    }
  };

  const handleAuthAction = async (action: AuthAccountAction) => {
    if (!canManageAuth || !employee) return;
    if (action === 'Deactivate' && isOwnerTargetFlag) {
      showFeedback('error', 'Workspace Owner cannot be deactivated.');
      return;
    }

    try {
      if (action === 'ResendInvite' || action === 'ResetLogin') {
        const apiAction = action === 'ResendInvite' ? 'Resend' : 'Reset';
        const res = await employeesApi.createLoginAccount(
          employee.id,
          apiAction
        );
        if (res.activateUrl) {
          setCopiedLink(false);
          setLinkDialog({
            title:
              action === 'ResendInvite'
                ? 'Invitation Link Regenerated'
                : 'Password Reset Link Generated',
            url: res.activateUrl,
            expiresAt: res.expiresAt,
          });
        }
        showFeedback(
          'success',
          action === 'ResendInvite'
            ? 'Invitation resent with a fresh 48h activation window.'
            : 'Password reset link generated.'
        );
      } else {
        await employeesApi.updateLoginAccount(employee.id, action);
        const labels: Record<
          Exclude<AuthAccountAction, 'ResendInvite' | 'ResetLogin'>,
          string
        > = {
          Activate: 'Auth account activated.',
          Deactivate: 'Auth account deactivated.',
          ResetFailedAttempts: 'Failed login attempts reset to 0.',
        };
        showFeedback('success', labels[action]);
      }
      loadEmployeeDetail();
    } catch (err) {
      showFeedback(
        'error',
        err instanceof ApiError ? err.message : 'Failed to update login account.'
      );
    }
  };

  const handleSaveManager = async () => {
    if (!canManageHierarchy || !employee) return;
    if (selectedManagerCreatesCycle) {
      showFeedback(
        'error',
        'Cannot assign this reporting manager because it would create a hierarchy cycle.'
      );
      return;
    }

    try {
      await employeesApi.setSupervisor(employee.id, selectedManagerId || null);
      setManagerOverride(null);
      showFeedback('success', 'Reporting line manager updated.');
      loadEmployeeDetail();
      reloadOptions();
    } catch (err) {
      showFeedback(
        'error',
        err instanceof ApiError ? err.message : 'Failed to update reporting manager.'
      );
    }
  };

  const handleConfirmArchive = async () => {
    if (!employee) return;
    if (isOwnerTargetFlag) {
      showFeedback('error', 'Workspace Owner cannot be archived.');
      setArchiveModalOpen(false);
      return;
    }

    try {
      if (employee.isArchived) {
        await employeesApi.restoreEmployee(employee.id);
        showFeedback('success', 'Employee restored to active directory.');
      } else {
        await employeesApi.archiveEmployee(employee.id);
        showFeedback('success', 'Employee soft-archived.');
      }
      setArchiveModalOpen(false);
      loadEmployeeDetail();
      reloadOptions();
    } catch (err) {
      showFeedback(
        'error',
        err instanceof ApiError ? err.message : 'Failed to update archive status.'
      );
      setArchiveModalOpen(false);
    }
  };

  // Gate 1: Module View permission
  if (!canViewEmployees || isForbiddenError) {
    return (
      <div className="mx-auto max-w-3xl py-12">
        <div className="rounded-[var(--radius-md)] border border-rose-200 bg-rose-50 p-6 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
          <h1 className="mt-3 text-lg font-bold text-[var(--text-primary)]">
            Access Restricted
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            You do not have <span className="font-semibold">Employees: View</span>{' '}
            permission to inspect this employee profile.
          </p>
          <Link
            href="/employees"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] active:bg-[var(--accent-pressed)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Employees
          </Link>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-12 w-64 animate-pulse rounded-[var(--radius-md)] bg-[var(--surface-subtle)]" />
        <div className="h-64 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl py-12">
        <div className="rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 p-6 text-center">
          <AlertTriangle className="mx-auto h-8 w-8 text-[var(--status-lost)]" />
          <p className="mt-2 text-sm font-medium text-[var(--status-lost)]">
            {loadError}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-4"
            onClick={() => void loadEmployeeDetail()}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Retry
          </Button>
        </div>
      </div>
    );
  }

  if (isScopeForbidden) {
    return (
      <div className="mx-auto max-w-3xl py-12">
        <div className="rounded-[var(--radius-md)] border border-amber-200 bg-amber-50 p-6 text-center">
          <Lock className="mx-auto h-10 w-10 text-amber-600" />
          <h1 className="mt-3 text-lg font-bold text-[var(--text-primary)]">
            Access Restricted
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Your current visibility scope does not grant permission to view this
            employee profile.
          </p>
          <Link
            href="/employees"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] active:bg-[var(--accent-pressed)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Employees
          </Link>
        </div>
      </div>
    );
  }

  // Gate 2: Not found
  if (!employee) {
    return (
      <div className="mx-auto max-w-3xl py-12">
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center shadow-sm">
          <Users className="mx-auto h-10 w-10 text-[var(--text-muted)]" />
          <h1 className="mt-3 text-lg font-bold text-[var(--text-primary)]">
            Employee Not Found
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            No employee record matches ID{' '}
            <code className="font-mono">{employeeId}</code>.
          </p>
          <Link
            href="/employees"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] active:bg-[var(--accent-pressed)]"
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
        <div className="rounded-[var(--radius-md)] border border-amber-200 bg-amber-50 p-6 text-center">
          <Lock className="mx-auto h-10 w-10 text-amber-600" />
          <h1 className="mt-3 text-lg font-bold text-[var(--text-primary)]">
            Access Restricted
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Your current access level does not grant permission to view{' '}
            <span className="font-semibold">{employee.fullName}</span>.
          </p>
          <Link
            href="/employees"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] active:bg-[var(--accent-pressed)]"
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
          <Link href="/employees">
            <Button
              variant="secondary"
              size="sm"
              icon={<ArrowLeft className="h-3.5 w-3.5" />}
            >
              Directory
            </Button>
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[20px] font-semibold leading-tight tracking-[-0.015em] text-[var(--text-primary)]">
                {employee.fullName}
              </h1>
              <StatusDot
                status={authAccount?.status ?? employee.accountStatus}
              />
              {employee.isArchived && (
                <StatusDot status="Archived" tone="muted" />
              )}
              {isOwnerEmployee && (
                <span className="inline-flex items-center gap-1 rounded bg-[var(--accent-tint)] px-2 py-0.5 text-xs font-semibold text-[var(--accent)]">
                  <ShieldCheck className="h-3 w-3" />
                  Workspace Owner
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {employee.designation || 'No designation'}
            </p>
          </div>
        </div>

        {canArchiveEmployee && !isOwnerEmployee && (
          <Button
            variant={employee.isArchived ? 'secondary' : 'danger'}
            size="sm"
            icon={
              employee.isArchived ? (
                <RotateCcw className="h-3.5 w-3.5" />
              ) : (
                <Archive className="h-3.5 w-3.5" />
              )
            }
            onClick={() => setArchiveModalOpen(true)}
          >
            {employee.isArchived ? 'Restore Employee' : 'Archive Employee'}
          </Button>
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-[var(--radius-md)] border px-4 py-3 text-xs font-medium ${feedback.type === 'success'
            ? 'border-[var(--status-won)]/30 bg-[var(--status-won)]/10 text-[var(--status-won)]'
            : 'border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 text-[var(--status-lost)]'
            }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--status-won)]" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--status-lost)]" />
            )}
            <span>{feedback.text}</span>
            {versionConflict && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void loadEmployeeDetail()}
                icon={<RefreshCw className="h-3 w-3" />}
              >
                Reload
              </Button>
            )}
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
      <div className="border-b border-[var(--border)]">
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
              className={`border-b-2 px-1 py-2.5 text-sm font-medium transition-colors cursor-pointer ${activeTab === tab.key
                ? 'border-[var(--accent)] text-[var(--accent)]'
                : 'border-transparent text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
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
          <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-tint)] text-[var(--accent)]">
                  <UserCog className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">
                    Employee Profile
                  </h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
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
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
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
                    <label
                      htmlFor="emp-profile-fullname"
                      className="mb-1 block text-xs font-medium text-[var(--text-primary)]"
                    >
                      Full Name
                    </label>
                    <input
                      id="emp-profile-fullname"
                      name="fullName"
                      type="text"
                      required
                      value={profileForm.fullName}
                      onChange={(e) =>
                        setProfileForm((p) => ({
                          ...p,
                          fullName: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="emp-profile-email"
                      className="mb-1 block text-xs font-medium text-[var(--text-primary)]"
                    >
                      Email
                    </label>
                    <input
                      id="emp-profile-email"
                      name="email"
                      type="email"
                      required
                      disabled={isOwnerEmployee}
                      value={profileForm.email}
                      onChange={(e) =>
                        setProfileForm((p) => ({ ...p, email: e.target.value }))
                      }
                      className="w-full rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)] disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-secondary)]"
                    />
                    {isOwnerEmployee && (
                      <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                        Owner email cannot be reassigned.
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="emp-profile-phone"
                      className="mb-1 block text-xs font-medium text-[var(--text-primary)]"
                    >
                      Phone
                    </label>
                    <input
                      id="emp-profile-phone"
                      name="phone"
                      type="tel"
                      value={profileForm.phone}
                      onChange={(e) =>
                        setProfileForm((p) => ({ ...p, phone: e.target.value }))
                      }
                      className="w-full rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="emp-profile-dept"
                      className="mb-1 block text-xs font-medium text-[var(--text-primary)]"
                    >
                      Department
                    </label>
                    <input
                      id="emp-profile-dept"
                      name="department"
                      type="text"
                      value={profileForm.department}
                      onChange={(e) =>
                        setProfileForm((p) => ({
                          ...p,
                          department: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="emp-profile-designation"
                      className="mb-1 block text-xs font-medium text-[var(--text-primary)]"
                    >
                      Designation (Metadata)
                    </label>
                    <input
                      id="emp-profile-designation"
                      name="designation"
                      type="text"
                      value={profileForm.designation}
                      onChange={(e) =>
                        setProfileForm((p) => ({
                          ...p,
                          designation: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingProfile(false)}
                    className="rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] active:bg-[var(--accent-pressed)]"
                  >
                    Save Profile
                  </button>
                </div>
              </form>
            ) : (
              <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Full Name
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                    {employee.fullName}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Archive Status
                  </dt>
                  <dd className="mt-1 text-sm text-[var(--text-primary)]">
                    {employee.isArchived
                      ? 'Archived (Soft Deleted)'
                      : 'Active Record'}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Email Address
                  </dt>
                  <dd className="mt-1 flex items-center gap-1.5 text-sm text-[var(--text-primary)]">
                    <Mail className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <span>{employee.email}</span>
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Phone
                  </dt>
                  <dd className="mt-1 flex items-center gap-1.5 text-sm text-[var(--text-primary)]">
                    <Phone className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <span>{employee.phone || '—'}</span>
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Department
                  </dt>
                  <dd className="mt-1 text-sm text-[var(--text-primary)]">
                    {employee.department || '—'}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Created At
                  </dt>
                  <dd className="mt-1 text-sm text-[var(--text-primary)]">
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
                  <dd className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                    {employee.designation || 'Unassigned'}
                  </dd>
                </div>
              </dl>
            )}
          </section>

          {/* Decoupled AuthAccount Panel */}
          <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--surface-subtle)] text-[var(--text-primary)]">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">
                    Decoupled AuthAccount
                  </h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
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
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Auth Status
                    </dt>
                    <dd className="mt-1 flex items-center gap-2">
                      <StatusBadge status={authAccount.status} />
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Failed Login Attempts
                    </dt>
                    <dd className="mt-1 flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                      <span>{authAccount.failedLoginAttempts}</span>
                      {authAccount.failedLoginAttempts >= 3 && (
                        <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">
                          Elevated Failures
                        </span>
                      )}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Last Login
                    </dt>
                    <dd className="mt-1 text-sm text-[var(--text-primary)]">
                      {authAccount.lastLoginAt ? (
                        <div>
                          <span className="font-medium text-[var(--text-primary)]">
                            {formatRelativeTime(
                              authAccount.lastLoginAt,
                              workspace.timeZone,
                              now
                            )}
                          </span>
                          <div className="text-[11px] text-[var(--text-secondary)]">
                            {formatDateTime(
                              authAccount.lastLoginAt,
                              workspace.timeZone
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[var(--text-muted)]">Never signed in</span>
                      )}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      48h Activation Window
                    </dt>
                    <dd className="mt-1 text-sm text-[var(--text-primary)]">
                      {authAccount.status === 'Pending' &&
                        authAccount.activationExpiresAt ? (
                        <div>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${activationExpired
                              ? 'bg-rose-50 text-rose-700 ring-rose-200'
                              : 'bg-amber-50 text-amber-800 ring-amber-200'
                              }`}
                          >
                            <Clock className="h-3 w-3" />
                            {activationExpired
                              ? 'Expired (48h TTL elapsed)'
                              : 'Pending Activation'}
                          </span>
                          <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                            Expires:{' '}
                            {formatDateTime(
                              authAccount.activationExpiresAt,
                              workspace.timeZone
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-[var(--text-secondary)]">
                          {authAccount.status === 'Active'
                            ? 'Activated'
                            : 'No pending invite'}
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>

                {/* Auth Lifecycle Action Buttons */}
                <div className="border-t border-[var(--border)] pt-4">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Credential Lifecycle Actions
                  </p>
                  {canManageAuth ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={authAccount.status === 'Active'}
                        onClick={() => handleAuthAction('Activate')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] active:bg-[var(--accent-pressed)] disabled:cursor-not-allowed disabled:opacity-45"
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
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset Failed Attempts
                      </button>

                      <button
                        type="button"
                        onClick={() => handleAuthAction('ResendInvite')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-tint)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] hover:bg-indigo-100"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Resend Invite
                      </button>

                      {authAccount.status === 'Pending' && (
                        <button
                          type="button"
                          onClick={() => handleAuthAction('ResetLogin')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          Reset Login
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--text-secondary)]">
                      Requires <span className="font-semibold">Manage Login Accounts</span>{' '}
                      authority to modify login credentials.
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <p className="mt-4 text-sm text-[var(--text-secondary)]">
                No decoupled AuthAccount found for this employee.
              </p>
            )}
          </section>
        </div>
      )}

      {/* Tab 2: Interactive Zero-Inheritance Permission Matrix (No Visibility Scope UI) */}
      {activeTab === 'permissions' && (
        <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Permissions
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Explicit per-module action permissions for{' '}
                <span className="font-semibold text-[var(--text-primary)]">
                  {employee.fullName}
                </span>
                .
              </p>
            </div>

            {canManagePermissions && !draftPerms.isWorkspaceOwner && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleGrantAll}
                  className="rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-tint)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] hover:bg-indigo-100"
                >
                  Grant All
                </button>
                <button
                  type="button"
                  onClick={handleRevokeAll}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  Revoke All
                </button>
                <button
                  type="button"
                  disabled={!isDirty}
                  onClick={handleSavePermissions}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] active:bg-[var(--accent-pressed)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Save className="h-3.5 w-3.5" />
                  {isDirty ? 'Save Permissions' : 'Saved'}
                </button>
              </div>
            )}
          </div>

          {!canViewTargetPermissions ? (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <Lock className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                You do not have permission to view this employee&apos;s
                permissions. Viewing another employee&apos;s permissions requires{' '}
                <span className="font-semibold">
                  Manage Employee Permissions
                </span>{' '}
                authority.
              </span>
            </div>
          ) : (
            <>
              {draftPerms.isWorkspaceOwner && (
                <div className="mt-3 flex items-center gap-2 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-tint)] px-3.5 py-2.5 text-xs font-medium text-[var(--accent-text)]">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent-text)]" />
                  <span>
                    Workspace Owner has full unrestricted access across all 10
                    modules and special authorities.
                  </span>
                </div>
              )}

              {!canManagePermissions && !draftPerms.isWorkspaceOwner && (
                <div className="mt-3 flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
                  <Lock className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  <span>
                    Read-only view. Editing requires{' '}
                    <span className="font-semibold">
                      Manage Employee Permissions
                    </span>{' '}
                    authority.
                  </span>
                </div>
              )}

              {matrixError && (
                <div
                  role="alert"
                  className="mt-3 flex items-center gap-2 rounded-lg border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-3.5 py-2.5 text-xs text-[var(--status-lost)]"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{matrixError}</span>
                </div>
              )}

              {/* Matrix Table */}
              <div className="mt-4 overflow-x-auto rounded-lg border border-[var(--border)]">
                <table className="min-w-full divide-y divide-[var(--border)] text-left text-xs">
                  <thead className="bg-[var(--surface-subtle)]">
                    <tr>
                      <th className="px-4 py-3 font-semibold text-[var(--text-primary)]">
                        Module
                      </th>
                      {ALL_PERMISSION_ACTIONS.map((action) => (
                        <th
                          key={action}
                          className="px-2.5 py-3 text-center font-semibold text-[var(--text-primary)]"
                        >
                          {action}
                        </th>
                      ))}
                      <th className="px-4 py-3 font-semibold text-[var(--text-primary)]">
                        Visibility Scope
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] bg-[var(--surface)]">
                    {ALL_MODULES.map((mod) => {
                      const rule = draftPerms.modulePermissions[mod] ?? {
                        actions: [],
                        scope: 'OwnRecords',
                      };
                      const isReadOnly =
                        !canManagePermissions || draftPerms.isWorkspaceOwner;
                      const callerMaxScope: VisibilityScope =
                        permissions.isWorkspaceOwner
                          ? 'AllWorkspaceRecords'
                          : getScope(permissions, mod);
                      const callerMaxIdx =
                        VISIBILITY_SCOPE_ORDER.indexOf(callerMaxScope);
                      const hasRestrictedScopes =
                        !permissions.isWorkspaceOwner &&
                        callerMaxIdx < VISIBILITY_SCOPE_ORDER.length - 1;
                      const noActionsEnabled =
                        !draftPerms.isWorkspaceOwner &&
                        rule.actions.length === 0;
                      const scopeDisabled = isReadOnly || noActionsEnabled;
                      const effectiveScope: VisibilityScope =
                        draftPerms.isWorkspaceOwner
                          ? 'AllWorkspaceRecords'
                          : rule.scope;

                      return (
                        <tr key={mod} className="hover:bg-[var(--surface-subtle)]/70">
                          <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">
                            {mod === 'Capa' ? 'CR & CAPA' : mod}
                          </td>
                          {ALL_PERMISSION_ACTIONS.map((action) => {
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
                                  id={`perm-${mod}-${action}`}
                                  name={`perm-${mod}-${action}`}
                                  aria-label={`${mod} ${action}`}
                                  checked={checked}
                                  disabled={isReadOnly}
                                  onChange={() => handleToggleAction(mod, action)}
                                  className="h-4 w-4 rounded border-[var(--border-strong)] text-[var(--accent)] focus:ring-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-60"
                                />
                              </td>
                            );
                          })}
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-1.5">
                              <select
                                id={`scope-${mod}`}
                                name={`scope-${mod}`}
                                aria-label={`${mod} Visibility Scope`}
                                value={effectiveScope}
                                disabled={scopeDisabled}
                                onChange={(e) =>
                                  handleScopeChange(
                                    mod,
                                    e.target.value as VisibilityScope
                                  )
                                }
                                className="h-8 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:cursor-not-allowed disabled:bg-[var(--surface-subtle)] disabled:opacity-60"
                              >
                                {VISIBILITY_SCOPE_ORDER.map((sc, idx) => {
                                  const aboveCaller =
                                    !permissions.isWorkspaceOwner &&
                                    idx > callerMaxIdx;
                                  return (
                                    <option
                                      key={sc}
                                      value={sc}
                                      disabled={aboveCaller}
                                    >
                                      {aboveCaller
                                        ? `🔒 ${VISIBILITY_SCOPE_LABELS[sc]}`
                                        : VISIBILITY_SCOPE_LABELS[sc]}
                                    </option>
                                  );
                                })}
                              </select>
                              {hasRestrictedScopes && (
                                <span
                                  title={`Bounded delegation: capped at ${VISIBILITY_SCOPE_LABELS[callerMaxScope]}`}
                                  className="text-[var(--text-muted)]"
                                >
                                  <Lock className="h-3.5 w-3.5" />
                                </span>
                              )}
                            </div>
                            {noActionsEnabled && !isReadOnly && (
                              <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                                Enable an action to set scope
                              </p>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {/* Tab 3: Reporting Line Manager & Subordinate Hierarchy */}
      {activeTab === 'hierarchy' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
            <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-50 text-purple-700">
                <GitBranch className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  Reporting Line Manager
                </h2>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Explicit edge in{' '}
                  <code className="font-mono">reporting_hierarchies</code> with
                  cycle protection
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-4">
              <div className="rounded-lg bg-[var(--surface-subtle)] p-3 text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">
                  Current Manager:{' '}
                </span>
                {currentSupervisor ? (
                  <Link
                    href={`/employees/${currentSupervisor.id}`}
                    className="font-semibold text-[var(--accent)] hover:underline"
                  >
                    {currentSupervisor.fullName}
                  </Link>
                ) : (
                  <span className="font-medium text-[var(--text-primary)]">
                    None (Top-level / Workspace Root)
                  </span>
                )}
                {activeHierarchyRecord?.effectiveFrom && (
                  <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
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
                  className="block text-xs font-semibold text-[var(--text-primary)]"
                >
                  Assign Reporting Manager
                </label>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <select
                    id="reporting-manager-select"
                    name="supervisorEmployeeId"
                    value={selectedManagerId}
                    disabled={!canManageHierarchy}
                    onChange={(e) =>
                      setManagerOverride({
                        employeeId,
                        value: e.target.value,
                      })
                    }
                    className="flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:cursor-not-allowed disabled:bg-[var(--surface-subtle)]"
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
                      className="rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] active:bg-[var(--accent-pressed)] disabled:cursor-not-allowed disabled:opacity-45"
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

          <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">
                    Direct Reports &amp; Subordinate Hierarchy
                  </h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {directReports.length} direct · {subordinateIds.length}{' '}
                    total subordinates
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <h3 className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Direct Reports ({directReports.length})
                </h3>
                {directReports.length === 0 ? (
                  <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                    No direct reports assigned.
                  </p>
                ) : (
                  <ul className="mt-2 divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
                    {directReports.map((sub) => (
                      <li
                        key={sub.id}
                        className="flex items-center justify-between px-3 py-2 text-xs"
                      >
                        <div>
                          <Link
                            href={`/employees/${sub.id}`}
                            className="font-semibold text-[var(--accent)] hover:underline"
                          >
                            {sub.fullName}
                          </Link>
                          <p className="text-[11px] text-[var(--text-secondary)]">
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
                <h3 className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Indirect Subordinates ({indirectSubordinates.length})
                </h3>
                {indirectSubordinates.length === 0 ? (
                  <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                    No multi-level indirect subordinates.
                  </p>
                ) : (
                  <ul className="mt-2 divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
                    {indirectSubordinates.map((sub) => (
                      <li
                        key={sub.id}
                        className="flex items-center justify-between px-3 py-2 text-xs"
                      >
                        <div>
                          <Link
                            href={`/employees/${sub.id}`}
                            className="font-semibold text-[var(--accent)] hover:underline"
                          >
                            {sub.fullName}
                          </Link>
                          <p className="text-[11px] text-[var(--text-secondary)]">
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
        <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            Recent Security &amp; Lifecycle Audit Logs
          </h2>
          {employeeAuditLogs.length === 0 ? (
            <p className="mt-2 text-xs text-[var(--text-secondary)]">
              No security audit events recorded for this employee yet.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--border)]">
              {employeeAuditLogs.map((log, idx) => (
                <li
                  key={`${log.source}-${log.at}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                      {log.action}
                    </span>
                    {log.summary && (
                      <span className="ml-2 text-[var(--text-secondary)]">
                        {log.summary}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {formatRelativeTime(log.at, workspace.timeZone, now)}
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

      <Modal
        isOpen={Boolean(linkDialog)}
        onClose={() => setLinkDialog(null)}
        ariaLabel={linkDialog?.title ?? 'Account link'}
        maxWidthClassName="max-w-md"
        panelClassName="rounded-[var(--radius-md)] p-6 shadow-[var(--shadow-popover)]"
      >
        {linkDialog && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                {linkDialog.title}
              </h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Share this link with <strong>{employee.fullName}</strong>. Any
                previous link has been invalidated.
              </p>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="employee-action-link"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                One-time link
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="employee-action-link"
                  name="actionLink"
                  type="text"
                  readOnly
                  value={linkDialog.url}
                  onFocus={(e) => e.currentTarget.select()}
                  className="h-9 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 font-mono text-xs text-[var(--text-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(linkDialog.url);
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 1500);
                  }}
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {copiedLink ? (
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
              <p className="text-[11px] text-[var(--text-muted)]">
                Expires:{' '}
                {formatDateTime(linkDialog.expiresAt, workspace.timeZone)}
              </p>
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setLinkDialog(null)}
              >
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function EmployeeDetailPage() {
  return (
    <Suspense
      fallback={<div className="p-6 text-sm text-[var(--text-secondary)]">Loading...</div>}
    >
      <EmployeeDetailContent />
    </Suspense>
  );
}
