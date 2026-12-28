'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  Archive,
  Edit3,
  ExternalLink,
  Filter,
  GitBranch,
  LayoutList,
  MailCheck,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldOff,
  UserCheck,
  UserCog,
  X,
} from 'lucide-react';
import { AuthAccount, Employee, ReportingHierarchy, UserPermissions } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import {
  buildEmptyZeroInheritancePermissions,
  getDirectReportIds,
  hasAction,
  hasAuthority,
  isActivationExpired,
  selectCurrentPermissions,
  wouldCreateHierarchyCycle,
} from '@/store/rbac';
import {
  employeesApi,
  flattenHierarchyNodes,
  mapDetailToFrontend,
  mapListItemToFrontend,
} from '@/lib/api/employees';
import { ApiError } from '@/lib/api/client';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { formatDateTime, formatRelativeTime } from '@/lib/formatters';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Button,
  Drawer,
  Input,
  PopoverMenu,
  PopoverMenuItem,
  RowActionsMenu,
  Select,
  StatusDot,
  Table,
  TableColumn,
  useToast,
} from '@/components/ui';
import { EmptyState } from '@/components/shared/EmptyState';
import { ArchiveConfirmModal } from '@/components/shared/ArchiveConfirmModal';
import { Modal } from '@/components/shared/Modal';
import { MutationBanner } from '@/components/shared/MutationBanner';
import { useMutationFeedback } from '@/hooks/useMutationFeedback';
import { Pagination } from '@/components/shared/Pagination';
import { InviteEmployeeModal } from '@/components/employees/InviteEmployeeModal';
import { OrgHierarchyTree } from '@/components/employees/OrgHierarchyTree';
import { ALL_MODULES } from '@/components/employees/employeeHelpers';

type AuthStatusFilter = 'All' | 'Active' | 'Pending' | 'Deactivated';
type ViewMode = 'table' | 'tree';

function EmployeesDirectoryContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);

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
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AuthStatusFilter>('All');
  const [showArchived, setShowArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [authAccounts, setAuthAccounts] = useState<AuthAccount[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);

  const [treeEmployees, setTreeEmployees] = useState<Employee[]>([]);
  const [treeHierarchy, setTreeHierarchy] = useState<ReportingHierarchy[]>([]);
  const [isTreeLoading, setIsTreeLoading] = useState(false);

  const { employees: employeeOptions, reload: reloadOptions } = useEmployeeOptions();

  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<Employee | null>(null);
  const [reassignTarget, setReassignTarget] = useState<Employee | null>(null);
  const [selectedSupervisorId, setSelectedSupervisorId] = useState<string>('');
  const [isMutating, setIsMutating] = useState(false);
  const { bannerError, clearBannerError, reportError, reportSuccess } =
    useMutationFeedback();

  const drawerEmployeeId = searchParams.get('employee');
  const [drawerDetail, setDrawerDetail] = useState<{
    employee: Employee;
    authAccount: AuthAccount | null;
    supervisorEmployeeId: string | null;
    permissions?: UserPermissions;
  } | null>(null);

  const [reloadTick, setReloadTick] = useState(0);
  const [treeReloadTick, setTreeReloadTick] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (!canViewEmployees) return;

    let active = true;
    employeesApi
      .listEmployees({
        page,
        limit: pageSize,
        search: debouncedSearch || undefined,
        isArchived: showArchived,
        accountStatus: statusFilter === 'All' ? undefined : statusFilter,
      })
      .then(({ items, meta }) => {
        if (!active) return;
        const mapped = items.map(mapListItemToFrontend);
        setEmployees(mapped.map((m) => m.employee));
        setAuthAccounts(
          mapped
            .map((m) => m.authAccount)
            .filter((a): a is AuthAccount => a !== null)
        );
        setTotalItems(meta.total);
        setFetchError(null);
        setIsForbidden(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          if (err.status === 403) {
            setIsForbidden(true);
          } else {
            setFetchError(err.message);
          }
        } else {
          setFetchError('Failed to load employees.');
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [canViewEmployees, page, pageSize, debouncedSearch, showArchived, statusFilter, reloadTick]);

  useEffect(() => {
    if (viewMode !== 'tree' || !canViewEmployees) return;

    let active = true;
    employeesApi
      .getHierarchy()
      .then((res) => {
        if (!active) return;
        const flat = flattenHierarchyNodes(res.nodes);
        setTreeEmployees(flat.employees);
        setTreeHierarchy(flat.reportingHierarchy);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 403) {
          setIsForbidden(true);
        } else {
          setFetchError(
            err instanceof ApiError ? err.message : 'Failed to load hierarchy.'
          );
        }
      })
      .finally(() => {
        if (active) setIsTreeLoading(false);
      });

    return () => {
      active = false;
    };
  }, [viewMode, canViewEmployees, treeReloadTick]);

  useEffect(() => {
    if (!drawerEmployeeId || !canViewEmployees) return;

    let active = true;
    employeesApi
      .getEmployee(drawerEmployeeId)
      .then((dto) => {
        if (!active) return;
        const mapped = mapDetailToFrontend(dto);
        setDrawerDetail({
          employee: mapped.employee,
          authAccount: mapped.authAccount,
          supervisorEmployeeId: mapped.supervisorEmployeeId,
          permissions: mapped.permissions,
        });
      })
      .catch(() => {
        if (active) setDrawerDetail(null);
      });

    return () => {
      active = false;
    };
  }, [drawerEmployeeId, canViewEmployees]);

  const refreshAll = useCallback(() => {
    setIsLoading(true);
    setReloadTick((t) => t + 1);
    if (viewMode === 'tree') {
      setIsTreeLoading(true);
      setTreeReloadTick((t) => t + 1);
    }
    reloadOptions();
  }, [viewMode, reloadOptions]);

  const openDrawer = (empId: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('employee', empId);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const closeDrawer = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('employee');
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const authByEmployeeId = useMemo(() => {
    const map = new Map<string, AuthAccount>();
    for (const acc of authAccounts) {
      map.set(acc.employeeId, acc);
    }
    return map;
  }, [authAccounts]);

  const employeeById = useMemo(() => {
    const map = new Map<string, Employee>();
    for (const emp of employeeOptions) {
      map.set(emp.id, emp);
    }
    for (const emp of employees) {
      map.set(emp.id, emp);
    }
    return map;
  }, [employeeOptions, employees]);

  const handleAuthAction = async (
    emp: Employee,
    action: 'Activate' | 'Deactivate' | 'ResendInvite'
  ) => {
    if (action === 'Deactivate' && emp.id === workspace.ownerEmployeeId) {
      toast({
        title: 'Action not allowed',
        description: 'Workspace Owner cannot be deactivated.',
        variant: 'error',
      });
      return;
    }

    setIsMutating(true);
    try {
      if (action === 'ResendInvite') {
        const res = await employeesApi.createLoginAccount(emp.id, 'Resend');
        toast({
          title: `Resent activation invite to ${emp.email}`,
          description: res.activateUrl
            ? `Dev link: ${res.activateUrl}`
            : undefined,
          variant: 'success',
        });
      } else {
        await employeesApi.updateLoginAccount(emp.id, action);
        toast({
          title:
            action === 'Activate'
              ? `Reactivated ${emp.fullName}`
              : `Deactivated ${emp.fullName}`,
          variant: 'success',
        });
      }
      await refreshAll();
    } catch (err) {
      toast({
        title: 'Action failed',
        description: err instanceof ApiError ? err.message : 'Unable to update login account.',
        variant: 'error',
      });
    } finally {
      setIsMutating(false);
    }
  };

  const openReassignModal = (emp: Employee) => {
    setReassignTarget(emp);
    setSelectedSupervisorId(emp.supervisorEmployeeId ?? '');
  };

  const handleReassignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassignTarget) return;

    const newSup = selectedSupervisorId || null;
    setIsMutating(true);
    try {
      await employeesApi.setSupervisor(reassignTarget.id, newSup);
      const mgrName = newSup
        ? employeeById.get(newSup)?.fullName ?? 'Selected Manager'
        : 'Top-Level (No Manager)';
      toast({
        title: 'Reporting manager updated',
        description: `${reassignTarget.fullName} now reports to ${mgrName}.`,
        variant: 'success',
      });
      setReassignTarget(null);
      await refreshAll();
    } catch (err) {
      toast({
        title: 'Unable to update manager',
        description: err instanceof ApiError ? err.message : 'Failed to update reporting manager.',
        variant: 'error',
      });
    } finally {
      setIsMutating(false);
    }
  };

  const handleArchiveConfirm = async () => {
    if (!archiveTarget) return;
    const target = archiveTarget;

    if (target.id === workspace.ownerEmployeeId) {
      toast({
        title: 'Action not allowed',
        description: 'Workspace Owner cannot be archived.',
        variant: 'error',
      });
      setArchiveTarget(null);
      return;
    }

    setIsMutating(true);
    try {
      if (target.isArchived) {
        await employeesApi.restoreEmployee(target.id);
        reportSuccess(`Restored ${target.fullName}`);
      } else {
        await employeesApi.archiveEmployee(target.id);
        reportSuccess(`Archived ${target.fullName}`);
      }
      setArchiveTarget(null);
      await refreshAll();
    } catch (err) {
      reportError(err, 'Unable to update archive status.', 'Operation failed');
      setArchiveTarget(null);
    } finally {
      setIsMutating(false);
    }
  };

  const filterMenuItems: PopoverMenuItem[] = [
    { id: 'status:All', label: 'Status: All', selected: statusFilter === 'All' },
    {
      id: 'status:Active',
      label: 'Status: Active',
      statusDot: 'Active',
      selected: statusFilter === 'Active',
    },
    {
      id: 'status:Pending',
      label: 'Status: Pending',
      statusDot: 'Pending',
      selected: statusFilter === 'Pending',
    },
    {
      id: 'status:Deactivated',
      label: 'Status: Deactivated',
      statusDot: 'Deactivated',
      selected: statusFilter === 'Deactivated',
    },
    {
      id: 'archived:toggle',
      label: showArchived ? 'Hide Archived' : 'Show Archived',
      icon: <Archive className="h-3.5 w-3.5" />,
      selected: showArchived,
    },
  ];

  const handleFilterSelect = (item: PopoverMenuItem) => {
    if (item.id.startsWith('status:')) {
      setStatusFilter(item.id.replace('status:', '') as AuthStatusFilter);
      setPage(1);
    } else if (item.id === 'archived:toggle') {
      setShowArchived((prev) => !prev);
      setPage(1);
    }
  };

  const activeFilterCount =
    (statusFilter !== 'All' ? 1 : 0) + (showArchived ? 1 : 0);

  const clearFilters = () => {
    setSearchQuery('');
    setDebouncedSearch('');
    setStatusFilter('All');
    setShowArchived(false);
    setPage(1);
  };

  const getRowActions = (emp: Employee): PopoverMenuItem[] => {
    const auth = authByEmployeeId.get(emp.id) ?? null;
    const authStatus = auth?.status ?? emp.accountStatus;
    const isWorkspaceOwner = emp.id === workspace.ownerEmployeeId;

    const items: PopoverMenuItem[] = [
      {
        id: 'details',
        label: 'View details',
        icon: <ExternalLink className="h-3.5 w-3.5" />,
      },
    ];

    if (canEditEmployees) {
      items.push({
        id: 'edit',
        label: 'Edit & permissions',
        icon: <Edit3 className="h-3.5 w-3.5" />,
      });
    }

    if (canAssignManager) {
      items.push({
        id: 'manager',
        label: 'Reassign manager',
        icon: <UserCog className="h-3.5 w-3.5" />,
      });
    }

    if (canManageAuth) {
      if (authStatus === 'Active') {
        items.push({
          id: 'deactivate',
          label: 'Deactivate account',
          icon: <ShieldOff className="h-3.5 w-3.5" />,
          disabled: isWorkspaceOwner || isMutating,
          danger: true,
        });
      } else if (authStatus === 'Deactivated') {
        items.push({
          id: 'activate',
          label: 'Reactivate account',
          icon: <UserCheck className="h-3.5 w-3.5" />,
          disabled: isMutating,
        });
      } else if (authStatus === 'Pending') {
        items.push({
          id: 'resend',
          label: 'Resend invite',
          icon: <MailCheck className="h-3.5 w-3.5" />,
          disabled: isMutating,
        });
      }
    }

    if (canArchiveEmployees) {
      items.push({
        id: 'archive',
        label: emp.isArchived ? 'Restore employee' : 'Archive employee',
        icon: emp.isArchived ? (
          <RotateCcw className="h-3.5 w-3.5" />
        ) : (
          <Archive className="h-3.5 w-3.5" />
        ),
        disabled: isWorkspaceOwner || isMutating,
        danger: !emp.isArchived,
      });
    }

    return items;
  };

  const handleRowAction = (emp: Employee, item: PopoverMenuItem) => {
    switch (item.id) {
      case 'details':
        openDrawer(emp.id);
        break;
      case 'edit':
        router.push(`/employees/${emp.id}`);
        break;
      case 'manager':
        openReassignModal(emp);
        break;
      case 'deactivate':
        void handleAuthAction(emp, 'Deactivate');
        break;
      case 'activate':
        void handleAuthAction(emp, 'Activate');
        break;
      case 'resend':
        void handleAuthAction(emp, 'ResendInvite');
        break;
      case 'archive':
        setArchiveTarget(emp);
        break;
    }
  };

  const columns: TableColumn<Employee>[] = [
    {
      key: 'employee',
      header: 'Employee',
      render: (emp) => {
        const isWorkspaceOwner = emp.id === workspace.ownerEmployeeId;
        return (
          <div className="flex flex-col py-0.5">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[var(--text-primary)]">
                {emp.fullName}
              </span>
              {isWorkspaceOwner && (
                <span className="rounded bg-[var(--accent-tint)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                  Owner
                </span>
              )}
              {emp.isArchived && (
                <StatusDot status="Archived" tone="muted" />
              )}
            </div>
            <span className="text-xs text-[var(--text-muted)]">
              {emp.email}
            </span>
          </div>
        );
      },
    },
    {
      key: 'designation',
      header: 'Role / Dept',
      hideOnMobile: true,
      render: (emp) => (
        <div className="flex flex-col">
          <span className="text-[13px] text-[var(--text-primary)]">
            {emp.designation || '—'}
          </span>
          {emp.department && (
            <span className="text-[11px] text-[var(--text-muted)]">
              {emp.department}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'manager',
      header: 'Reporting Manager',
      hideOnMobile: true,
      render: (emp) => {
        const supervisor = emp.supervisorEmployeeId
          ? employeeById.get(emp.supervisorEmployeeId)
          : undefined;
        return supervisor ? (
          <span className="text-[13px] text-[var(--text-secondary)]">
            {supervisor.fullName}
          </span>
        ) : (
          <span className="text-xs text-[var(--text-muted)]">Top-Level</span>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (emp) => {
        const auth = authByEmployeeId.get(emp.id) ?? null;
        const authStatus = auth?.status ?? emp.accountStatus;
        const expired = isActivationExpired(auth, now);
        return (
          <div className="flex flex-wrap items-center gap-2">
            <StatusDot status={authStatus} />
            {expired && (
              <span className="text-[11px] font-medium text-[var(--status-lost)]">
                Expired
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'lastLogin',
      header: 'Last Login',
      hideOnMobile: true,
      render: (emp) => {
        const auth = authByEmployeeId.get(emp.id) ?? null;
        return (
          <span className="text-xs tabular-nums text-[var(--text-secondary)]">
            {auth?.lastLoginAt
              ? formatRelativeTime(auth.lastLoginAt, workspace.timeZone, now)
              : 'Never'}
          </span>
        );
      },
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      width: '52px',
      render: (emp) => (
        <RowActionsMenu
          items={getRowActions(emp)}
          onSelect={(item) => handleRowAction(emp, item)}
          ariaLabel={`Actions for ${emp.fullName}`}
        />
      ),
    },
  ];

  if (!canViewEmployees || isForbidden) {
    return (
      <div className="mx-auto max-w-2xl rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--status-lost)]">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
          Access Restricted
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          You do not have <strong>Employees: View</strong> permission to access
          the employee directory or reporting hierarchy.
        </p>
      </div>
    );
  }

  const visibleDrawerDetail =
    drawerEmployeeId && drawerDetail?.employee.id === drawerEmployeeId
      ? drawerDetail
      : null;
  const drawerEmployee = visibleDrawerDetail?.employee ?? null;
  const drawerAuth = visibleDrawerDetail?.authAccount ?? null;
  const drawerStatus = drawerEmployee
    ? drawerAuth?.status ?? drawerEmployee.accountStatus
    : 'Active';
  const drawerExpired = drawerEmployee
    ? isActivationExpired(drawerAuth, now)
    : false;
  const drawerSupervisor = visibleDrawerDetail?.supervisorEmployeeId
    ? employeeById.get(visibleDrawerDetail.supervisorEmployeeId) ?? null
    : null;
  const drawerDirectReportsCount = drawerEmployee
    ? getDirectReportIds(drawerEmployee.id, treeHierarchy, employeeOptions).length
    : 0;
  const drawerPerms = drawerEmployee
    ? visibleDrawerDetail?.permissions ??
      buildEmptyZeroInheritancePermissions(drawerEmployee.id)
    : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Employees"
        subtitle="Manage team members, access status, and reporting lines."
        actionLabel={canCreateEmployees ? '+ Invite Employee' : undefined}
        onAction={
          canCreateEmployees ? () => setInviteModalOpen(true) : undefined
        }
        secondarySlot={
          <div className="inline-flex rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <LayoutList className="h-3.5 w-3.5" />
              Directory
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'tree'
                  ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" />
              Hierarchy
            </button>
          </div>
        }
      />

      <MutationBanner message={bannerError} onDismiss={clearBannerError} />

      {fetchError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-xs text-[var(--status-lost)]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{fetchError}</span>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void refreshAll()}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Search + Filter Bar */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="min-w-[240px] flex-1">
            <Input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name or email..."
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>

          <PopoverMenu
            align="right"
            widthClassName="w-56"
            items={filterMenuItems}
            onSelect={handleFilterSelect}
            ariaLabel="Filter employees"
            trigger={
              <Button
                variant="secondary"
                size="md"
                icon={<Filter className="h-3.5 w-3.5" />}
              >
                Filter
                {activeFilterCount > 0 && (
                  <span className="ml-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-semibold text-[var(--accent-foreground)] tabular-nums">
                    {activeFilterCount}
                  </span>
                )}
              </Button>
            }
          />
        </div>

        {/* Removable filter chips */}
        {(statusFilter !== 'All' || showArchived) && (
          <div className="flex flex-wrap items-center gap-2">
            {statusFilter !== 'All' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text-primary)]">
                Status: {statusFilter}
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('All');
                    setPage(1);
                  }}
                  aria-label="Remove status filter"
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {showArchived && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text-primary)]">
                Archived: Included
                <button
                  type="button"
                  onClick={() => {
                    setShowArchived(false);
                    setPage(1);
                  }}
                  aria-label="Remove archived filter"
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Main Content View */}
      {viewMode === 'tree' ? (
        isTreeLoading ? (
          <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-12 animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-subtle)]"
              />
            ))}
          </div>
        ) : (
          <OrgHierarchyTree
            employees={treeEmployees}
            authAccounts={authAccounts}
            reportingHierarchy={treeHierarchy}
            now={now}
            onViewDetails={(emp) => openDrawer(emp.id)}
            canEdit={canEditEmployees}
          />
        )
      ) : isLoading ? (
        <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="h-12 animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-subtle)]"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <Table
            data={employees}
            columns={columns}
            rowKey={(emp) => emp.id}
            onRowClick={(emp) => openDrawer(emp.id)}
            selectedRowId={drawerEmployeeId}
            emptyState={
              <EmptyState
                title="No employees match"
                description="Try adjusting your search or filter criteria."
                actionLabel={
                  searchQuery || activeFilterCount > 0
                    ? 'Clear filters'
                    : undefined
                }
                onAction={
                  searchQuery || activeFilterCount > 0
                    ? clearFilters
                    : undefined
                }
              />
            }
          />
          {totalItems > 0 && (
            <Pagination
              page={page}
              pageSize={pageSize}
              totalItems={totalItems}
              onPageChange={setPage}
              onPageSizeChange={(next) => {
                setPageSize(next);
                setPage(1);
              }}
            />
          )}
        </div>
      )}

      {/* 480px Employee Detail Drawer synced with ?employee=<id> */}
      <Drawer
        open={Boolean(drawerEmployee)}
        onClose={closeDrawer}
        widthClassName="max-w-[480px]"
        title={drawerEmployee?.fullName ?? 'Employee'}
        subtitle={
          drawerEmployee
            ? `${drawerEmployee.designation || 'No designation'} · ${drawerEmployee.email}`
            : undefined
        }
        headerActions={
          drawerEmployee ? (
            <Link href={`/employees/${drawerEmployee.id}`}>
              <Button
                variant="secondary"
                size="sm"
                icon={<ExternalLink className="h-3.5 w-3.5" />}
              >
                Full Profile
              </Button>
            </Link>
          ) : null
        }
        footer={
          drawerEmployee ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {canAssignManager && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openReassignModal(drawerEmployee)}
                  >
                    Reassign Manager
                  </Button>
                )}
                {canManageAuth && drawerStatus === 'Active' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={drawerEmployee.id === workspace.ownerEmployeeId || isMutating}
                    onClick={() =>
                      void handleAuthAction(drawerEmployee, 'Deactivate')
                    }
                  >
                    Deactivate
                  </Button>
                )}
                {canManageAuth && drawerStatus === 'Deactivated' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isMutating}
                    onClick={() => void handleAuthAction(drawerEmployee, 'Activate')}
                  >
                    Reactivate
                  </Button>
                )}
                {canManageAuth && drawerStatus === 'Pending' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isMutating}
                    onClick={() =>
                      void handleAuthAction(drawerEmployee, 'ResendInvite')
                    }
                  >
                    Resend Invite
                  </Button>
                )}
              </div>
              {canArchiveEmployees && (
                <Button
                  variant={drawerEmployee.isArchived ? 'secondary' : 'danger'}
                  size="sm"
                  disabled={drawerEmployee.id === workspace.ownerEmployeeId || isMutating}
                  onClick={() => setArchiveTarget(drawerEmployee)}
                >
                  {drawerEmployee.isArchived ? 'Restore' : 'Archive'}
                </Button>
              )}
            </div>
          ) : null
        }
      >
        {drawerEmployee && drawerPerms && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5">
              <StatusDot status={drawerStatus} />
              {drawerExpired && (
                <span className="text-xs font-medium text-[var(--status-lost)]">
                  · Invite Expired
                </span>
              )}
              {drawerEmployee.isArchived && (
                <StatusDot status="Archived" tone="muted" />
              )}
              {drawerEmployee.id === workspace.ownerEmployeeId && (
                <span className="ml-auto rounded bg-[var(--accent-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                  Workspace Owner
                </span>
              )}
            </div>

            <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Profile
              </h3>
              <dl className="mt-3 space-y-2.5 text-[13px]">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[var(--text-secondary)]">Email</dt>
                  <dd className="font-medium text-[var(--text-primary)]">
                    {drawerEmployee.email}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[var(--text-secondary)]">Phone</dt>
                  <dd className="tabular-nums text-[var(--text-primary)]">
                    {drawerEmployee.phone || '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[var(--text-secondary)]">Department</dt>
                  <dd className="text-[var(--text-primary)]">
                    {drawerEmployee.department || '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[var(--text-secondary)]">Designation</dt>
                  <dd className="text-[var(--text-primary)]">
                    {drawerEmployee.designation || '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[var(--text-secondary)]">Added</dt>
                  <dd className="tabular-nums text-[var(--text-secondary)]">
                    {formatDateTime(drawerEmployee.createdAt, workspace.timeZone)}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Access &amp; Reporting
              </h3>
              <dl className="mt-3 space-y-2.5 text-[13px]">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[var(--text-secondary)]">Last Login</dt>
                  <dd className="tabular-nums text-[var(--text-primary)]">
                    {drawerAuth?.lastLoginAt
                      ? formatRelativeTime(
                          drawerAuth.lastLoginAt,
                          workspace.timeZone,
                          now
                        )
                      : 'Never'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[var(--text-secondary)]">
                    Reporting Manager
                  </dt>
                  <dd className="font-medium text-[var(--text-primary)]">
                    {drawerSupervisor ? drawerSupervisor.fullName : 'Top-Level'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[var(--text-secondary)]">Direct Reports</dt>
                  <dd className="tabular-nums text-[var(--text-primary)]">
                    {drawerDirectReportsCount}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Module Permissions
                </h3>
                <Link
                  href={`/employees/${drawerEmployee.id}`}
                  className="text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  Configure
                </Link>
              </div>
              <div className="mt-3 space-y-2">
                {ALL_MODULES.map((mod) => {
                  const modPerm = drawerPerms.modulePermissions[mod];
                  const actions = drawerPerms.isWorkspaceOwner
                    ? ['All']
                    : modPerm?.actions ?? [];
                  const scopeLabel = drawerPerms.isWorkspaceOwner
                    ? 'AllWorkspaceRecords'
                    : modPerm?.scope ?? 'OwnRecords';
                  return (
                    <div
                      key={mod}
                      className="flex items-center justify-between gap-2 border-b border-[var(--border)]/60 pb-1.5 text-xs last:border-b-0 last:pb-0"
                    >
                      <span className="font-medium text-[var(--text-primary)]">
                        {mod}
                      </span>
                      <span className="text-[var(--text-secondary)]">
                        {actions.length > 0
                          ? `${actions.join(', ')} (${scopeLabel})`
                          : 'No access'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </Drawer>

      {/* Invite Employee Modal */}
      <InviteEmployeeModal
        isOpen={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        onInvited={(emp) => {
          toast({
            title: `Invited ${emp.fullName}`,
            description:
              'Account created with Pending status and zero inherited permissions.',
            variant: 'success',
          });
          void refreshAll();
        }}
      />

      {/* Reassign Manager Modal */}
      <Modal
        isOpen={Boolean(reassignTarget)}
        onClose={() => setReassignTarget(null)}
        ariaLabel="Reassign Reporting Manager"
        isSubmitting={isMutating}
        maxWidthClassName="max-w-md"
        panelClassName="rounded-[var(--radius-md)] shadow-[var(--shadow-popover)]"
      >
        {reassignTarget && (
          <>
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Reassign Reporting Manager
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {reassignTarget.fullName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReassignTarget(null)}
                className="rounded-[var(--radius-sm)] p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleReassignSubmit} className="space-y-4 p-5">
              <Select
                label="New Reporting Manager"
                value={selectedSupervisorId}
                onChange={(e) => setSelectedSupervisorId(e.target.value)}
                hint="Cycle protection prevents assigning a direct or indirect subordinate as a reporting manager."
              >
                <option value="">No Reporting Manager (Top-Level)</option>
                {employeeOptions
                  .filter((e) => !e.isArchived && e.id !== reassignTarget.id)
                  .sort((a, b) => a.fullName.localeCompare(b.fullName))
                  .map((candidate) => {
                    const createsCycle = wouldCreateHierarchyCycle(
                      reassignTarget.id,
                      candidate.id,
                      treeHierarchy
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
              </Select>

              <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setReassignTarget(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={isMutating}>
                  {isMutating ? 'Saving...' : 'Save Manager'}
                </Button>
              </div>
            </form>
          </>
        )}
      </Modal>

      {/* Soft Archive / Restore Modal */}
      <ArchiveConfirmModal
        isOpen={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => void handleArchiveConfirm()}
        entityType="Employee"
        entityName={archiveTarget?.fullName ?? ''}
        isCurrentlyArchived={Boolean(archiveTarget?.isArchived)}
      />
    </div>
  );
}

export default function EmployeesDirectoryPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-[var(--text-secondary)]">
          Loading employees...
        </div>
      }
    >
      <EmployeesDirectoryContent />
    </Suspense>
  );
}
