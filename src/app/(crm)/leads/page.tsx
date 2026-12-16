'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Archive,
  ArrowRightLeft,
  Download,
  Edit3,
  Eye,
  Filter,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  canAccessRecord,
  getDirectReportIds,
  getScope,
  getSubordinateIds,
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import {
  addLead,
  appendAuditLog,
  appendHistory,
  convertLeadAtomic,
  toggleArchiveLead,
  updateLead,
} from '@/store/slices/crmSlice';
import { HistoryRecord, Lead, LeadStatus } from '@/types/crm';
import { formatRelativeTime } from '@/lib/formatters';
import { PageHeader } from '@/components/layout/PageHeader';
import { PermissionGate } from '@/components/shared/PermissionGate';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import { LeadFormModal } from '@/components/leads/LeadFormModal';
import {
  AtomicConversionPayload,
  ConvertLeadModal,
} from '@/components/leads/ConvertLeadModal';
import { LeadDetailDrawer } from '@/components/leads/LeadDetailDrawer';
import { getScopeVisibleEmployees } from '@/components/dashboard/dashboardFilters';
import {
  Button,
  Input,
  PopoverMenu,
  PopoverMenuItem,
  RowActionsMenu,
  StatusDot,
  Table,
  TableColumn,
  TableSkeleton,
  getInitials,
  useToast,
} from '@/components/ui';

type SavedView = 'all' | 'my' | 'unassigned' | 'archived';

const LEAD_STATUSES: LeadStatus[] = [
  'New',
  'Contacted',
  'Qualified',
  'Proposal Sent',
  'Negotiation',
  'Won',
  'Lost',
];

let leadHistorySeq = 1;
function createLeadHistoryRecord(
  entityId: string,
  actionType: string,
  performedBy: string,
  previousValue?: string,
  newValue?: string
): HistoryRecord {
  const id = `hist_lead_${Date.now()}_${leadHistorySeq++}`;
  return {
    id,
    entityType: 'Lead',
    entityId,
    actionType,
    previousValue,
    newValue,
    performedBy,
    createdAt: new Date().toISOString(),
  };
}

function LeadsListContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();
  const { toast } = useToast();

  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const employees = useAppSelector((s) => s.employees.employees);
  const reportingHierarchy = useAppSelector(
    (s) => s.employees.reportingHierarchy
  );
  const leads = useAppSelector((s) => s.crm.leads);
  const companies = useAppSelector((s) => s.crm.companies);
  const pipelines = useAppSelector((s) => s.crm.pipelines);

  const [now, setNow] = useState<number | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setNow(Date.now());
      setHydrated(true);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const canViewLeads = hasAction(permissions, 'Leads', 'View');
  const canCreateLeads = hasAction(permissions, 'Leads', 'Create');
  const canEditLeads = hasAction(permissions, 'Leads', 'Edit');
  const canDeleteLeads = hasAction(permissions, 'Leads', 'Delete');
  const canAssignLeads = hasAction(permissions, 'Leads', 'Assign');
  const canCreateCustomer = hasAction(permissions, 'Customers', 'Create');
  const maxAllowedScope = getScope(permissions, 'Leads');

  const [savedView, setSavedView] = useState<SavedView>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [convertTarget, setConvertTarget] = useState<Lead | null>(null);

  const openLeadId = searchParams.get('lead');
  const drawerLead = useMemo(
    () => (openLeadId ? leads.find((l) => l.id === openLeadId) ?? null : null),
    [leads, openLeadId]
  );

  const openLeadDrawer = (leadId: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('lead', leadId);
    router.replace(`/leads?${params.toString()}`, { scroll: false });
  };

  const closeLeadDrawer = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('lead');
    const qs = params.toString();
    router.replace(qs ? `/leads?${qs}` : '/leads', { scroll: false });
  };

  const directReportIds = useMemo(
    () => getDirectReportIds(currentUser.id, reportingHierarchy, employees),
    [reportingHierarchy, employees, currentUser.id]
  );

  const subordinateIds = useMemo(
    () => getSubordinateIds(currentUser.id, reportingHierarchy, employees),
    [reportingHierarchy, employees, currentUser.id]
  );

  const accessibleEmployees = useMemo(
    () =>
      getScopeVisibleEmployees(
        employees,
        maxAllowedScope,
        currentUser.id,
        directReportIds,
        subordinateIds
      ),
    [employees, maxAllowedScope, currentUser.id, directReportIds, subordinateIds]
  );

  const effectiveOwnerFilter = useMemo(() => {
    if (ownerFilter === 'all') return 'all';
    return accessibleEmployees.some((e) => e.id === ownerFilter)
      ? ownerFilter
      : 'all';
  }, [ownerFilter, accessibleEmployees]);

  // All leads visible to current user (for saved view counts)
  const visibleLeads = useMemo(
    () =>
      leads.filter((lead) =>
        canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Leads',
          ownerId: lead.createdBy,
          assignedToId: lead.assignedEmployeeId,
          reportingHierarchy,
          employees,
        })
      ),
    [leads, permissions, currentUser.id, reportingHierarchy, employees]
  );

  const viewCounts = useMemo(() => {
    let all = 0;
    let my = 0;
    let unassigned = 0;
    let archived = 0;

    for (const lead of visibleLeads) {
      if (lead.isArchived) {
        archived += 1;
      } else {
        all += 1;
        if (lead.assignedEmployeeId === currentUser.id) my += 1;
        if (!lead.assignedEmployeeId) unassigned += 1;
      }
    }

    return { all, my, unassigned, archived };
  }, [visibleLeads, currentUser.id]);

  // Filtered rows for table
  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleLeads.filter((lead) => {
      if (savedView === 'archived') {
        if (!lead.isArchived) return false;
      } else {
        if (lead.isArchived) return false;
        if (savedView === 'my' && lead.assignedEmployeeId !== currentUser.id) {
          return false;
        }
        if (savedView === 'unassigned' && lead.assignedEmployeeId) {
          return false;
        }
      }

      if (statusFilter === 'Converted' && !lead.convertedAt) return false;
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'Converted' &&
        lead.leadStatus !== statusFilter
      ) {
        return false;
      }
      if (sourceFilter !== 'all' && lead.leadSource !== sourceFilter) {
        return false;
      }
      if (
        effectiveOwnerFilter !== 'all' &&
        lead.assignedEmployeeId !== effectiveOwnerFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${lead.fullName} ${lead.companyName ?? ''} ${
          lead.emailAddress
        } ${lead.serviceInterested}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    visibleLeads,
    savedView,
    currentUser.id,
    statusFilter,
    sourceFilter,
    effectiveOwnerFilter,
    searchQuery,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredLeads.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedLeads = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredLeads.slice(start, start + pageSize);
  }, [filteredLeads, safePage, pageSize]);

  const getEmployeeName = (employeeId?: string) =>
    employees.find((e) => e.id === employeeId)?.fullName ?? 'Unassigned';

  const appendLeadHistory = (
    entityId: string,
    actionType: string,
    previousValue?: string,
    newValue?: string
  ) => {
    const record = createLeadHistoryRecord(
      entityId,
      actionType,
      currentUser.id,
      previousValue,
      newValue
    );
    dispatch(appendHistory(record));
  };

  const handleSaveLead = (saved: Lead) => {
    const existing = leads.find((l) => l.id === saved.id);
    if (existing) {
      dispatch(updateLead(saved));
      appendLeadHistory(
        saved.id,
        'Lead Updated',
        `Status: ${existing.leadStatus} | Service: ${existing.serviceInterested}`,
        `Status: ${saved.leadStatus} | Service: ${saved.serviceInterested}`
      );
      toast({
        title: `Updated ${saved.fullName}`,
        variant: 'success',
      });
    } else {
      dispatch(addLead(saved));
      appendLeadHistory(
        saved.id,
        'Lead Created',
        undefined,
        `Status: ${saved.leadStatus} | Source: ${saved.leadSource}`
      );
      toast({
        title: `Created lead ${saved.fullName}`,
        variant: 'success',
      });
    }
  };

  const handleInlineStatusChange = (lead: Lead, nextStatus: LeadStatus) => {
    if (!canEditLeads || lead.isArchived || lead.leadStatus === nextStatus) {
      return;
    }
    const prevLead = lead;
    const nowIso = new Date().toISOString();

    try {
      dispatch(updateLead({ ...lead, leadStatus: nextStatus, updatedAt: nowIso }));
      appendLeadHistory(lead.id, 'Status Changed', prevLead.leadStatus, nextStatus);
      toast({
        title: `Status updated to ${nextStatus}`,
        description: lead.fullName,
        variant: 'success',
      });
    } catch {
      dispatch(updateLead(prevLead));
      toast({
        title: 'Could not update status',
        description: 'Changes have been rolled back.',
        variant: 'error',
      });
    }
  };

  const handleInlineOwnerChange = (lead: Lead, nextOwnerId: string) => {
    if (!canAssignLeads || lead.isArchived) return;
    const normalizedId = nextOwnerId === '__unassigned__' ? undefined : nextOwnerId;
    if (lead.assignedEmployeeId === normalizedId) return;

    const prevLead = lead;
    const prevOwner = getEmployeeName(lead.assignedEmployeeId);
    const nextOwner = getEmployeeName(normalizedId);

    try {
      dispatch(
        updateLead({
          ...lead,
          assignedEmployeeId: normalizedId,
          updatedAt: new Date().toISOString(),
        })
      );
      appendLeadHistory(lead.id, 'Owner Reassigned', prevOwner, nextOwner);
      toast({
        title: `Assigned to ${nextOwner}`,
        description: lead.fullName,
        variant: 'success',
      });
    } catch {
      dispatch(updateLead(prevLead));
      toast({
        title: 'Could not reassign owner',
        description: 'Changes have been rolled back.',
        variant: 'error',
      });
    }
  };

  const handleArchiveToggleWithUndo = (lead: Lead) => {
    const willArchive = !lead.isArchived;
    dispatch(toggleArchiveLead(lead.id));
    appendLeadHistory(
      lead.id,
      willArchive ? 'Lead Soft-Archived' : 'Lead Restored',
      `isArchived: ${lead.isArchived}`,
      `isArchived: ${willArchive}`
    );

    toast({
      title: willArchive ? `Archived ${lead.fullName}` : `Restored ${lead.fullName}`,
      variant: 'default',
      actionLabel: 'Undo',
      onAction: () => {
        dispatch(toggleArchiveLead(lead.id));
        appendLeadHistory(
          lead.id,
          willArchive ? 'Lead Restored (Undo)' : 'Lead Soft-Archived (Undo)',
          `isArchived: ${willArchive}`,
          `isArchived: ${!willArchive}`
        );
        toast({
          title: willArchive ? `Restored ${lead.fullName}` : `Archived ${lead.fullName}`,
          variant: 'success',
        });
      },
    });
  };

  const handleAtomicConvert = (payload: AtomicConversionPayload) => {
    if (!convertTarget) return;
    dispatch(
      convertLeadAtomic({
        leadId: convertTarget.id,
        convertedAt: payload.convertedAt,
        newCompany: payload.isNewCompany ? payload.company : undefined,
        existingCompanyId: payload.isNewCompany ? undefined : payload.company.id,
        newContact: payload.contact,
        newDeal: payload.deal,
      })
    );
    dispatch(appendHistory(payload.historyRecord));
    dispatch(appendAuditLog(payload.auditLog));
    toast({
      title: 'Lead converted',
      description: payload.deal
        ? `Created deal "${payload.deal.dealName}"`
        : `Created contact "${payload.contact.fullName}"`,
      variant: 'success',
    });
    setConvertTarget(null);
  };

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Full Name',
      'Email',
      'Phone',
      'Company',
      'Service Interested',
      'Source',
      'Status',
      'Owner',
      'Archived',
      'Updated At',
    ];
    const rows = filteredLeads.map((l) => [
      l.id,
      l.fullName,
      l.emailAddress,
      l.phoneNumber ?? '',
      l.companyName ?? '',
      l.serviceInterested,
      l.leadSource,
      l.convertedAt ? `${l.leadStatus} (Converted)` : l.leadStatus,
      getEmployeeName(l.assignedEmployeeId),
      String(l.isArchived),
      l.updatedAt,
    ]);
    const csv = [headers, ...rows]
      .map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${workspace.slug}-leads-export.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const hasActiveFilters =
    statusFilter !== 'all' ||
    sourceFilter !== 'all' ||
    effectiveOwnerFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const clearAllFilters = () => {
    setStatusFilter('all');
    setSourceFilter('all');
    setOwnerFilter('all');
    setSearchQuery('');
    setPage(1);
  };

  const statusMenuItems: PopoverMenuItem[] = LEAD_STATUSES.map((st) => ({
    id: st,
    label: st,
    statusDot: st,
  }));

  const ownerMenuItems: PopoverMenuItem[] = [
    { id: '__unassigned__', label: 'Unassigned', avatarInitials: '—' },
    ...accessibleEmployees.map((emp) => ({
      id: emp.id,
      label: emp.fullName,
      description: emp.designation,
      avatarInitials: getInitials(emp.fullName),
    })),
  ];

  const columns: TableColumn<Lead>[] = [
    {
      key: 'name',
      header: 'Lead & Company',
      render: (lead) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-[var(--text-primary)]">
            {lead.fullName}
          </p>
          <p className="truncate text-[12px] text-[var(--text-muted)]">
            {lead.companyName ?? 'Individual'} · {lead.leadSource}
          </p>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      render: (lead) => (
        <div className="min-w-0">
          <p className="truncate text-[var(--text-primary)]">
            {lead.emailAddress}
          </p>
          <p className="truncate text-[12px] text-[var(--text-muted)]">
            {lead.phoneNumber ?? '—'}
          </p>
        </div>
      ),
    },
    {
      key: 'service',
      header: 'Service',
      render: (lead) => (
        <span className="line-clamp-1 max-w-[200px] text-[var(--text-secondary)]">
          {lead.serviceInterested}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (lead) => (
        <div className="flex items-center gap-2">
          {canEditLeads && !lead.isArchived ? (
            <PopoverMenu
              searchable
              searchPlaceholder="Change status..."
              selectedId={lead.leadStatus}
              items={statusMenuItems}
              onSelect={(item) =>
                handleInlineStatusChange(lead, item.id as LeadStatus)
              }
              ariaLabel={`Change status for ${lead.fullName}`}
              trigger={
                <button
                  type="button"
                  className="inline-flex items-center rounded-[var(--radius-sm)] px-1.5 py-0.5 transition-colors hover:bg-[var(--border)]/50 cursor-pointer"
                >
                  <StatusDot status={lead.leadStatus} />
                </button>
              }
            />
          ) : (
            <StatusDot status={lead.leadStatus} />
          )}
          {lead.convertedAt && (
            <span className="text-[11px] font-medium text-[var(--status-won)]">
              Converted
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'owner',
      header: 'Owner',
      render: (lead) => {
        const ownerName = getEmployeeName(lead.assignedEmployeeId);
        if (canAssignLeads && !lead.isArchived) {
          return (
            <PopoverMenu
              searchable
              searchPlaceholder="Assign owner..."
              selectedId={lead.assignedEmployeeId ?? '__unassigned__'}
              items={ownerMenuItems}
              onSelect={(item) => handleInlineOwnerChange(lead, item.id)}
              ariaLabel={`Assign owner for ${lead.fullName}`}
              trigger={
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-1.5 py-0.5 text-[13px] text-[var(--text-primary)] transition-colors hover:bg-[var(--border)]/50 cursor-pointer"
                >
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-tint)] text-[10px] font-semibold text-[var(--accent-text)]">
                    {lead.assignedEmployeeId ? getInitials(ownerName) : '—'}
                  </span>
                  <span className="truncate max-w-[120px]">{ownerName}</span>
                </button>
              }
            />
          );
        }
        return (
          <span className="text-[13px] text-[var(--text-secondary)]">
            {ownerName}
          </span>
        );
      },
    },
    {
      key: 'updated',
      header: 'Updated',
      render: (lead) => (
        <span className="text-[12px] text-[var(--text-muted)] tabular-nums whitespace-nowrap">
          {formatRelativeTime(lead.updatedAt, workspace.timeZone, now)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      width: '48px',
      render: (lead) => {
        const canConvert =
          !lead.isArchived &&
          !lead.convertedAt &&
          canEditLeads &&
          canCreateCustomer;

        const items: PopoverMenuItem[] = [
          {
            id: 'view',
            label: 'View details',
            icon: <Eye className="h-3.5 w-3.5" />,
          },
          ...(canEditLeads
            ? [
                {
                  id: 'edit',
                  label: 'Edit lead',
                  icon: <Edit3 className="h-3.5 w-3.5" />,
                },
              ]
            : []),
          ...(canConvert
            ? [
                {
                  id: 'convert',
                  label: 'Convert to deal',
                  icon: <ArrowRightLeft className="h-3.5 w-3.5" />,
                },
              ]
            : []),
          ...(canDeleteLeads
            ? [
                {
                  id: 'archive',
                  label: lead.isArchived ? 'Restore lead' : 'Archive lead',
                  icon: lead.isArchived ? (
                    <RotateCcw className="h-3.5 w-3.5" />
                  ) : (
                    <Archive className="h-3.5 w-3.5" />
                  ),
                  danger: !lead.isArchived,
                },
              ]
            : []),
        ];

        return (
          <RowActionsMenu
            ariaLabel={`Actions for ${lead.fullName}`}
            items={items}
            onSelect={(item) => {
              if (item.id === 'view') {
                openLeadDrawer(lead.id);
              } else if (item.id === 'edit') {
                setEditingLead(lead);
                setFormModalOpen(true);
              } else if (item.id === 'convert') {
                setConvertTarget(lead);
              } else if (item.id === 'archive') {
                handleArchiveToggleWithUndo(lead);
              }
            }}
          />
        );
      },
    },
  ];

  if (!canViewLeads) {
    return (
      <div className="mx-auto mt-12 max-w-lg rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
        <ShieldAlert className="mx-auto mb-3 h-7 w-7 text-[var(--status-lost)]" />
        <h1 className="text-[16px] font-semibold text-[var(--text-primary)]">
          Access Restricted
        </h1>
        <p className="mt-1.5 text-[13px] text-[var(--text-secondary)]">
          You do not have <span className="font-medium">Leads: View</span>{' '}
          permission in {workspace.companyName}.
        </p>
      </div>
    );
  }

  const savedViews: { id: SavedView; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: viewCounts.all },
    { id: 'my', label: 'My leads', count: viewCounts.my },
    { id: 'unassigned', label: 'Unassigned', count: viewCounts.unassigned },
    { id: 'archived', label: 'Archived', count: viewCounts.archived },
  ];

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) +
    (sourceFilter !== 'all' ? 1 : 0) +
    (effectiveOwnerFilter !== 'all' ? 1 : 0);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Leads"
        subtitle="Track every enquiry from first contact to qualified opportunity."
        secondarySlot={
          <PermissionGate module="Leads" action="Export">
            <Button
              variant="secondary"
              size="md"
              icon={<Download className="h-4 w-4" />}
              onClick={handleExportCsv}
            >
              Export
            </Button>
          </PermissionGate>
        }
        primaryAction={
          <PermissionGate module="Leads" action="Create">
            <Button
              variant="primary"
              size="md"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditingLead(null);
                setFormModalOpen(true);
              }}
            >
              New Lead
            </Button>
          </PermissionGate>
        }
      />

      {/* Saved Views + Search + Filter Popover */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Saved View Pills */}
        <div
          role="tablist"
          aria-label="Saved lead views"
          className="inline-flex flex-wrap items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-1"
        >
          {savedViews.map((view) => {
            const active = savedView === view.id;
            return (
              <button
                key={view.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSavedView(view.id);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-[13px] font-medium transition-colors duration-[var(--duration-fast)] cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-tint)] text-[var(--accent-text)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{view.label}</span>
                <span className="text-[11px] opacity-75 tabular-nums">
                  {view.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search + Single Filter Popover */}
        <div className="flex items-center gap-2">
          <div className="w-full sm:w-64">
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search leads..."
              leftIcon={<Search className="h-4 w-4" />}
              aria-label="Search leads"
            />
          </div>

          <PopoverMenu
            open={filterMenuOpen}
            onOpenChange={setFilterMenuOpen}
            align="right"
            widthClassName="w-72"
            ariaLabel="Filter leads"
            trigger={
              <Button
                variant="secondary"
                size="md"
                icon={<Filter className="h-4 w-4" />}
              >
                Filter
                {activeFilterCount > 0 && (
                  <span className="ml-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-semibold text-[var(--accent-foreground)] tabular-nums">
                    {activeFilterCount}
                  </span>
                )}
              </Button>
            }
          >
            <div className="space-y-3 p-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Status
                </label>
                <select
                  aria-label="Filter by Status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="h-8 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                >
                  <option value="all">All Statuses</option>
                  {LEAD_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                  <option value="Converted">Converted Only</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Owner
                </label>
                <select
                  aria-label="Filter by Owner"
                  value={effectiveOwnerFilter}
                  onChange={(e) => {
                    setOwnerFilter(e.target.value);
                    setPage(1);
                  }}
                  className="h-8 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                >
                  <option value="all">All Owners</option>
                  {accessibleEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Source
                </label>
                <select
                  aria-label="Filter by Source"
                  value={sourceFilter}
                  onChange={(e) => {
                    setSourceFilter(e.target.value);
                    setPage(1);
                  }}
                  className="h-8 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                >
                  <option value="all">All Sources</option>
                  {workspace.leadSources.map((src) => (
                    <option key={src} value={src}>
                      {src}
                    </option>
                  ))}
                </select>
              </div>

              {activeFilterCount > 0 && (
                <div className="flex justify-end border-t border-[var(--border)] pt-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setStatusFilter('all');
                      setOwnerFilter('all');
                      setSourceFilter('all');
                      setPage(1);
                    }}
                  >
                    Reset filters
                  </Button>
                </div>
              )}
            </div>
          </PopoverMenu>
        </div>
      </div>

      {/* Removable Active Filter Chips */}
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {statusFilter !== 'all' && (
            <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-xs text-[var(--text-primary)]">
              <span className="text-[var(--text-muted)]">Status:</span>
              <span className="font-medium">{statusFilter}</span>
              <button
                type="button"
                aria-label="Remove status filter"
                onClick={() => {
                  setStatusFilter('all');
                  setPage(1);
                }}
                className="ml-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {effectiveOwnerFilter !== 'all' && (
            <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-xs text-[var(--text-primary)]">
              <span className="text-[var(--text-muted)]">Owner:</span>
              <span className="font-medium">
                {getEmployeeName(effectiveOwnerFilter)}
              </span>
              <button
                type="button"
                aria-label="Remove owner filter"
                onClick={() => {
                  setOwnerFilter('all');
                  setPage(1);
                }}
                className="ml-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {sourceFilter !== 'all' && (
            <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-xs text-[var(--text-primary)]">
              <span className="text-[var(--text-muted)]">Source:</span>
              <span className="font-medium">{sourceFilter}</span>
              <button
                type="button"
                aria-label="Remove source filter"
                onClick={() => {
                  setSourceFilter('all');
                  setPage(1);
                }}
                className="ml-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          <button
            type="button"
            onClick={clearAllFilters}
            className="px-1.5 py-0.5 text-xs font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
          >
            Clear all
          </button>
        </div>
      )}

      {/* Table / Skeleton / EmptyState */}
      {!hydrated ? (
        <TableSkeleton rows={6} columns={6} />
      ) : filteredLeads.length === 0 ? (
        <EmptyState
          title="No leads match these filters."
          description={
            hasActiveFilters
              ? 'Try clearing or adjusting your search and filter criteria.'
              : savedView === 'archived'
              ? 'Archived leads will appear here.'
              : 'Add your first lead to start tracking enquiries.'
          }
          actionLabel={
            hasActiveFilters
              ? 'Clear filters'
              : canCreateLeads && savedView !== 'archived'
              ? 'Add lead'
              : undefined
          }
          onAction={
            hasActiveFilters
              ? clearAllFilters
              : canCreateLeads && savedView !== 'archived'
              ? () => {
                  setEditingLead(null);
                  setFormModalOpen(true);
                }
              : undefined
          }
          actionVariant={hasActiveFilters ? 'secondary' : 'primary'}
        />
      ) : (
        <div className="space-y-3">
          <Table
            data={paginatedLeads}
            columns={columns}
            rowKey={(lead) => lead.id}
            selectedRowId={openLeadId}
            onRowClick={(lead) => openLeadDrawer(lead.id)}
            mobileRender={(lead) => (
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                      {lead.fullName}
                    </p>
                    <p className="truncate text-xs text-[var(--text-muted)]">
                      {lead.companyName ?? 'Individual'} · {lead.leadSource}
                    </p>
                  </div>
                  <StatusDot status={lead.leadStatus} />
                </div>
                <p className="truncate text-xs text-[var(--text-secondary)]">
                  {lead.serviceInterested}
                </p>
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span>{getEmployeeName(lead.assignedEmployeeId)}</span>
                  <span className="tabular-nums">
                    {formatRelativeTime(lead.updatedAt, workspace.timeZone, now)}
                  </span>
                </div>
              </div>
            )}
          />

          <Pagination
            page={safePage}
            pageSize={pageSize}
            totalItems={filteredLeads.length}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        </div>
      )}

      {/* Right-Side Detail Drawer (URL-synced ?lead=<id>) */}
      <LeadDetailDrawer
        lead={drawerLead}
        open={Boolean(openLeadId)}
        onClose={closeLeadDrawer}
        assignableEmployees={accessibleEmployees}
        now={now}
      />

      {/* Create / Edit Modal */}
      {formModalOpen && (
        <LeadFormModal
          isOpen={formModalOpen}
          onClose={() => {
            setFormModalOpen(false);
            setEditingLead(null);
          }}
          initialLead={editingLead}
          assignableEmployees={accessibleEmployees}
          onSave={handleSaveLead}
        />
      )}

      {/* Convert Modal from Row Action */}
      {convertTarget && (
        <ConvertLeadModal
          isOpen={Boolean(convertTarget)}
          onClose={() => setConvertTarget(null)}
          lead={convertTarget}
          existingCompanies={companies}
          pipelines={pipelines}
          onConvert={handleAtomicConvert}
        />
      )}
    </div>
  );
}

export default function LeadsListPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={6} columns={6} />}>
      <LeadsListContent />
    </Suspense>
  );
}
