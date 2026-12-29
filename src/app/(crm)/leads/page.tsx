'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Archive,
  ArrowRightLeft,
  Download,
  Edit3,
  Eye,
  Filter,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import {
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import { Lead, LeadStatus } from '@/types/crm';
import { leadsApi, mapLeadDto } from '@/lib/api/leads';
import { ApiError } from '@/lib/api/client';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { useScopedEmployeeFilterOptions } from '@/hooks/useScopedEmployeeFilterOptions';
import { formatRelativeTime } from '@/lib/formatters';
import { PageHeader } from '@/components/layout/PageHeader';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import { LeadFormModal } from '@/components/leads/LeadFormModal';
import { ConvertLeadModal } from '@/components/leads/ConvertLeadModal';
import { MutationBanner } from '@/components/shared/MutationBanner';
import { useMutationFeedback } from '@/hooks/useMutationFeedback';
import {
  Button,
  Input,
  PopoverMenuItem,
  RowActionsMenu,
  StatusDot,
  Table,
  TableColumn,
  TableSkeleton,
  getInitials,
  useToast,
} from '@/components/ui';

type SavedView = 'all' | 'my' | 'archived';

const LEAD_STATUSES: LeadStatus[] = [
  'New',
  'Contacted',
  'Qualified',
  'Proposal Sent',
  'Negotiation',
  'Won',
  'Lost',
];

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function LeadsListContent() {
  const router = useRouter();
  const { toast } = useToast();

  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const { employees: employeeOptions } = useEmployeeOptions();
  const {
    options: filterEmployeeOptions,
    shouldShowFilter: showEmployeeFilter,
  } = useScopedEmployeeFilterOptions('Leads', hasAction(permissions, 'Leads', 'View'));

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const canViewLeads = hasAction(permissions, 'Leads', 'View');
  const canCreateLeads = hasAction(permissions, 'Leads', 'Create');
  const canEditLeads = hasAction(permissions, 'Leads', 'Edit');
  const canDeleteLeads = hasAction(permissions, 'Leads', 'Delete');
  const canExport = hasAction(permissions, 'Leads', 'Export');
  const canCreateCustomer = hasAction(permissions, 'Customers', 'Create');

  const [savedView, setSavedView] = useState<SavedView>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftStatus, setDraftStatus] = useState<string>('all');
  const [draftSource, setDraftSource] = useState<string>('all');
  const [draftOwner, setDraftOwner] = useState<string>('all');
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const [rows, setRows] = useState<Array<{ lead: Lead; version: number }>>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<{
    lead: Lead;
    version: number;
  } | null>(null);
  const [convertTarget, setConvertTarget] = useState<Lead | null>(null);
  const { bannerError, clearBannerError, reportError, reportSuccess } =
    useMutationFeedback();

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const reload = useCallback(() => {
    setIsLoading(true);
    setFetchError(null);
    setIsForbidden(false);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!canViewLeads) return;

    let active = true;
    const effectiveAssignee =
      savedView === 'my'
        ? currentUser.id
        : ownerFilter !== 'all'
          ? ownerFilter
          : undefined;

    leadsApi
      .listLeads({
        page,
        limit: pageSize,
        search: debouncedSearch || undefined,
        leadStatus:
          statusFilter !== 'all' ? (statusFilter as LeadStatus) : undefined,
        leadSource: sourceFilter !== 'all' ? sourceFilter : undefined,
        assignedEmployeeId: effectiveAssignee,
        isArchived: savedView === 'archived',
        sort: 'createdAt:desc',
      })
      .then(({ items, meta }) => {
        if (!active) return;
        setRows(items.map(mapLeadDto));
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
          setFetchError('Failed to load leads.');
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    canViewLeads,
    page,
    pageSize,
    debouncedSearch,
    statusFilter,
    sourceFilter,
    ownerFilter,
    savedView,
    currentUser.id,
    reloadTick,
  ]);

  const employeeMap = useMemo(
    () => new Map(employeeOptions.map((e) => [e.id, e])),
    [employeeOptions]
  );

  const handleArchiveToggle = async (lead: Lead) => {
    try {
      if (lead.isArchived) {
        await leadsApi.restoreLead(lead.id);
        reportSuccess(`Restored "${lead.fullName}"`);
      } else {
        await leadsApi.archiveLead(lead.id);
        reportSuccess(`Archived "${lead.fullName}"`);
      }
      reload();
    } catch (err) {
      reportError(err, 'Unable to update lead.', 'Action failed');
    }
  };

  const handleExportCsv = async () => {
    try {
      const effectiveAssignee =
        savedView === 'my'
          ? currentUser.id
          : ownerFilter !== 'all'
            ? ownerFilter
            : undefined;
      const { items } = await leadsApi.listLeads({
        page: 1,
        limit: 100,
        search: debouncedSearch || undefined,
        leadStatus:
          statusFilter !== 'all' ? (statusFilter as LeadStatus) : undefined,
        leadSource: sourceFilter !== 'all' ? sourceFilter : undefined,
        assignedEmployeeId: effectiveAssignee,
        isArchived: savedView === 'archived',
        sort: 'createdAt:desc',
      });

      const header = [
        'Full Name',
        'Email',
        'Phone',
        'Company',
        'Service',
        'Source',
        'Status',
        'Created At',
      ]
        .map(escapeCsvCell)
        .join(',');

      const lines = items.map((l) =>
        [
          l.fullName,
          l.emailAddress,
          l.phoneNumber ?? '',
          l.companyName ?? '',
          l.serviceInterested ?? '',
          l.leadSource ?? '',
          l.leadStatus,
          l.createdAt,
        ]
          .map(escapeCsvCell)
          .join(',')
      );

      const blob = new Blob([[header, ...lines].join('\r\n')], {
        type: 'text/csv;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `leads-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast({
        title: 'Export failed',
        description:
          err instanceof ApiError ? err.message : 'Unable to export CSV.',
        variant: 'error',
      });
    }
  };

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) +
    (sourceFilter !== 'all' ? 1 : 0) +
    (ownerFilter !== 'all' ? 1 : 0);

  const toggleFilterPanel = () => {
    if (!filterOpen) {
      setDraftStatus(statusFilter);
      setDraftSource(sourceFilter);
      setDraftOwner(ownerFilter);
    }
    setFilterOpen((prev) => !prev);
  };

  const applyDraftFilters = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setStatusFilter(draftStatus);
    setSourceFilter(draftSource);
    setOwnerFilter(draftOwner);
    setPage(1);
  };

  const clearDraftFilters = () => {
    setDraftStatus('all');
    setDraftSource('all');
    setDraftOwner('all');
    setStatusFilter('all');
    setSourceFilter('all');
    setOwnerFilter('all');
    setPage(1);
  };

  const clearFilters = () => {
    setSearchQuery('');
    setDebouncedSearch('');
    clearDraftFilters();
  };

  const tableRows = rows.map((r) => r.lead);
  const versionById = new Map(rows.map((r) => [r.lead.id, r.version]));

  const getRowActions = (lead: Lead): PopoverMenuItem[] => {
    const items: PopoverMenuItem[] = [
      { id: 'view', label: 'View details', icon: <Eye className="h-3.5 w-3.5" /> },
    ];
    if (canEditLeads) {
      items.push({
        id: 'edit',
        label: 'Edit lead',
        icon: <Edit3 className="h-3.5 w-3.5" />,
      });
    }
    if (canEditLeads && canCreateCustomer && !lead.convertedAt && !lead.isArchived) {
      items.push({
        id: 'convert',
        label: 'Convert lead',
        icon: <ArrowRightLeft className="h-3.5 w-3.5" />,
      });
    }
    if (canDeleteLeads) {
      items.push({
        id: 'archive',
        label: lead.isArchived ? 'Restore lead' : 'Archive lead',
        icon: lead.isArchived ? (
          <RotateCcw className="h-3.5 w-3.5" />
        ) : (
          <Archive className="h-3.5 w-3.5" />
        ),
        danger: !lead.isArchived,
      });
    }
    return items;
  };

  const columns: TableColumn<Lead>[] = [
    {
      key: 'name',
      header: 'Lead',
      render: (lead) => (
        <div className="flex flex-col py-0.5">
          <span className="font-semibold text-[var(--text-primary)]">
            {lead.fullName}
          </span>
          <span className="text-xs text-[var(--text-muted)]">
            {lead.companyName ? `${lead.companyName} · ` : ''}
            {lead.emailAddress}
          </span>
        </div>
      ),
    },
    {
      key: 'service',
      header: 'Service / Source',
      hideOnMobile: true,
      render: (lead) => (
        <div className="flex flex-col">
          <span className="text-[13px] text-[var(--text-primary)]">
            {lead.serviceInterested || '—'}
          </span>
          <span className="text-[11px] text-[var(--text-muted)]">
            {lead.leadSource}
          </span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (lead) => <StatusDot status={lead.leadStatus} />,
    },
    {
      key: 'owner',
      header: savedView === 'my' ? 'Assigned By' : 'Assigned To',
      hideOnMobile: true,
      render: (lead) => {
        if (savedView === 'my') {
          const assigner = lead.assignedBy;
          if (!assigner) {
            const label =
              lead.leadSource === 'Website' ? 'Web intake' : '-';
            return (
              <div className="flex flex-col">
                <span className="text-xs text-[var(--text-muted)]">
                  {label}
                </span>
                {lead.assignedAt && (
                  <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                    {formatRelativeTime(lead.assignedAt, workspace.timeZone, now)}
                  </span>
                )}
              </div>
            );
          }
          const displayName =
            assigner.id === currentUser.id ? 'You' : assigner.fullName;
          return (
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent-tint)] text-[10px] font-semibold text-[var(--accent)]">
                {getInitials(assigner.fullName)}
              </span>
              <div className="flex flex-col">
                <span className="text-[13px] text-[var(--text-secondary)]">
                  {displayName}
                </span>
                {lead.assignedAt && (
                  <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                    {formatRelativeTime(lead.assignedAt, workspace.timeZone, now)}
                  </span>
                )}
              </div>
            </div>
          );
        }

        const owner = lead.assignedEmployeeId
          ? employeeMap.get(lead.assignedEmployeeId)
          : undefined;
        return owner ? (
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent-tint)] text-[10px] font-semibold text-[var(--accent)]">
              {getInitials(owner.fullName)}
            </span>
            <span className="text-[13px] text-[var(--text-secondary)]">
              {owner.fullName}
            </span>
          </div>
        ) : (
          <span className="text-xs text-[var(--text-muted)]">Unassigned</span>
        );
      },
    },
    {
      key: 'created',
      header: 'Created',
      hideOnMobile: true,
      render: (lead) => (
        <span className="text-xs tabular-nums text-[var(--text-secondary)]">
          {formatRelativeTime(lead.createdAt, workspace.timeZone, now)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      width: '52px',
      render: (lead) => (
        <RowActionsMenu
          items={getRowActions(lead)}
          ariaLabel={`Actions for ${lead.fullName}`}
          onSelect={(item) => {
            if (item.id === 'view') router.push(`/leads/${lead.id}`);
            else if (item.id === 'edit') {
              setEditingEntry({ lead, version: versionById.get(lead.id) ?? 0 });
              setFormModalOpen(true);
            } else if (item.id === 'convert') setConvertTarget(lead);
            else if (item.id === 'archive') void handleArchiveToggle(lead);
          }}
        />
      ),
    },
  ];

  if (!canViewLeads || isForbidden) {
    return (
      <div className="mx-auto max-w-2xl rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--status-lost)]">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
          Access Restricted
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          You do not have <strong>Leads: View</strong> permission.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Leads"
        subtitle="Capture, qualify, and convert inbound and outbound inquiries."
        primaryAction={
          <div className="flex items-center gap-2">
            {canExport && (
              <Button
                variant="secondary"
                size="md"
                icon={<Download className="h-3.5 w-3.5" />}
                onClick={() => void handleExportCsv()}
              >
                Export CSV
              </Button>
            )}
            {canCreateLeads && (
              <Button
                variant="primary"
                size="md"
                icon={<Plus className="h-4 w-4" />}
                onClick={() => {
                  setEditingEntry(null);
                  setFormModalOpen(true);
                }}
              >
                New Lead
              </Button>
            )}
          </div>
        }
      />

      <MutationBanner message={bannerError} onDismiss={clearBannerError} />

      {/* Saved views */}
      <div className="inline-flex rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-xs">
        {(
          [
            { key: 'all', label: 'All Active' },
            { key: 'my', label: 'Assigned to Me' },
            { key: 'archived', label: 'Archived' },
          ] as Array<{ key: SavedView; label: string }>
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setSavedView(tab.key);
              setPage(1);
            }}
            className={`rounded-[var(--radius-sm)] px-3 py-1.5 font-medium cursor-pointer ${
              savedView === tab.key
                ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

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
            onClick={reload}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Search + Filters */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="min-w-[240px] flex-1">
            <Input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name, email, or company..."
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <Button
            type="button"
            variant={filterOpen ? 'primary' : 'secondary'}
            size="md"
            aria-expanded={filterOpen}
            aria-controls="leads-filter-panel"
            icon={<Filter className="h-3.5 w-3.5" />}
            onClick={toggleFilterPanel}
          >
            <span className="inline-flex items-center gap-1.5">
              Filter
              {activeFilterCount > 0 && (
                <span
                  className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-semibold ${
                    filterOpen
                      ? 'bg-white/25 text-white'
                      : 'bg-[var(--accent)] text-white'
                  }`}
                >
                  {activeFilterCount}
                </span>
              )}
            </span>
          </Button>
        </div>

        {filterOpen && (
          <div
            id="leads-filter-panel"
            role="region"
            aria-label="Leads filters"
            className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5"
          >
            <form onSubmit={applyDraftFilters} className="space-y-3">
              <div
                className={`grid grid-cols-1 gap-3 ${
                  showEmployeeFilter ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                }`}
              >
                <div className="space-y-1">
                  <label
                    htmlFor="leads-filter-status"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Status
                  </label>
                  <select
                    id="leads-filter-status"
                    name="status"
                    value={draftStatus}
                    onChange={(e) => setDraftStatus(e.target.value)}
                    className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="all">All Statuses</option>
                    {LEAD_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="leads-filter-source"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Source
                  </label>
                  <select
                    id="leads-filter-source"
                    name="source"
                    value={draftSource}
                    onChange={(e) => setDraftSource(e.target.value)}
                    className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="all">All Sources</option>
                    {workspace.leadSources.map((src) => (
                      <option key={src} value={src}>
                        {src}
                      </option>
                    ))}
                  </select>
                </div>

                {showEmployeeFilter && (
                  <div className="space-y-1">
                    <label
                      htmlFor="leads-filter-owner"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Employee
                    </label>
                    <select
                      id="leads-filter-owner"
                      name="owner"
                      value={draftOwner}
                      onChange={(e) => setDraftOwner(e.target.value)}
                      className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    >
                      <option value="all">All</option>
                      {filterEmployeeOptions.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.isMe ? 'Me' : emp.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {LEAD_STATUSES.map((st) => {
                    const active = draftStatus === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          setDraftStatus((prev) => (prev === st ? 'all' : st))
                        }
                        className={`rounded-full border px-3 py-1 text-[13px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm'
                            : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 hover:bg-[var(--surface)]'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    type="button"
                    onClick={clearDraftFilters}
                  >
                    Clear
                  </Button>
                  <Button variant="primary" size="sm" type="submit">
                    Apply
                  </Button>
                </div>
              </div>
            </form>
          </div>
        )}

        {activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {statusFilter !== 'all' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs">
                Status: {statusFilter}
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setPage(1);
                  }}
                  className="cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {sourceFilter !== 'all' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs">
                Source: {sourceFilter}
                <button
                  type="button"
                  onClick={() => {
                    setSourceFilter('all');
                    setPage(1);
                  }}
                  className="cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {ownerFilter !== 'all' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs">
                Owner: {employeeMap.get(ownerFilter)?.fullName ?? ownerFilter}
                <button
                  type="button"
                  onClick={() => {
                    setOwnerFilter('all');
                    setPage(1);
                  }}
                  className="cursor-pointer"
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

      {isLoading ? (
        <TableSkeleton rows={6} columns={5} />
      ) : (
        <div className="space-y-3">
          <Table
            data={tableRows}
            columns={columns}
            rowKey={(l) => l.id}
            onRowClick={(l) => router.push(`/leads/${l.id}`)}
            emptyState={
              <EmptyState
                title="No leads found"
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

      {formModalOpen && (
        <LeadFormModal
          isOpen={formModalOpen}
          onClose={() => {
            setFormModalOpen(false);
            setEditingEntry(null);
          }}
          initialLead={editingEntry?.lead}
          expectedVersion={editingEntry?.version ?? 0}
          onSaved={() => {
            toast({
              title: editingEntry ? 'Lead updated' : 'Lead created',
              variant: 'success',
            });
            reload();
          }}
        />
      )}

      {convertTarget && (
        <ConvertLeadModal
          isOpen={Boolean(convertTarget)}
          onClose={() => setConvertTarget(null)}
          lead={convertTarget}
          onConverted={(res) => {
            toast({
              title: 'Lead converted',
              variant: 'success',
            });
            const dealId = res.deal?.id ?? res.deal?._id;
            const companyId = res.company.id ?? res.company._id;
            if (dealId) {
              router.push(`/deals/${dealId}`);
            } else if (companyId) {
              router.push(`/customers/${companyId}`);
            } else {
              reload();
            }
          }}
        />
      )}
    </div>
  );
}

export default function LeadsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-[var(--text-secondary)]">
          Loading leads...
        </div>
      }
    >
      <LeadsListContent />
    </Suspense>
  );
}
