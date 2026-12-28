'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  Archive,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { capaApi, CapaDto, SupportIssueDto } from '@/lib/api/capa';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import { useMutationFeedback } from '@/hooks/useMutationFeedback';
import { formatDateTime } from '@/lib/formatters';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Input, Select, Table, TableColumn } from '@/components/ui';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import { ArchiveConfirmModal } from '@/components/shared/ArchiveConfirmModal';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { RequestFormModal } from '@/components/capa/RequestFormModal';
import { CapaFormModal } from '@/components/capa/CapaFormModal';
import {
  CAPA_STATUS_LABELS,
  categoryLabel,
  CHANGE_TYPES,
  changeTypeLabel,
  DEFAULT_SERVICE_TYPES,
  ISSUE_CATEGORIES,
  severityBadgeClasses,
  statusBadgeClasses,
} from '@/components/capa/capaHelpers';

type CapaTab = 'issues' | 'changeRequests' | 'capas';

function CapaPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);
  const { bannerError, clearBannerError, reportError, reportSuccess } =
    useMutationFeedback();

  const canView = hasAction(permissions, 'Capa', 'View');
  const canCreate = hasAction(permissions, 'Capa', 'Create');
  const canDelete = hasAction(permissions, 'Capa', 'Delete');

  const serviceTypes = useMemo(
    () =>
      workspace.serviceTypes && workspace.serviceTypes.length > 0
        ? workspace.serviceTypes
        : DEFAULT_SERVICE_TYPES,
    [workspace.serviceTypes]
  );

  const rawTab = searchParams.get('tab');
  const initialTab: CapaTab =
    rawTab === 'capas'
      ? 'capas'
      : rawTab === 'changeRequests'
        ? 'changeRequests'
        : 'issues';
  const [activeTab, setActiveTab] = useState<CapaTab>(initialTab);

  // Issues / Change Requests shared list state
  const [rows, setRows] = useState<SupportIssueDto[]>([]);
  const [rowsTotal, setRowsTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState('');
  const [serviceTypeFilter, setServiceTypeFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [changeTypeFilter, setChangeTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [listLoading, setListLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const [selectedIssueIds, setSelectedIssueIds] = useState<string[]>([]);

  // CAPAs state
  const [capas, setCapas] = useState<CapaDto[]>([]);
  const [capasTotal, setCapasTotal] = useState(0);
  const [capasPage, setCapasPage] = useState(1);
  const [capasLimit, setCapasLimit] = useState(10);
  const [capasServiceType, setCapasServiceType] = useState('');
  const [capasCategory, setCapasCategory] = useState('');
  const [capasStatus, setCapasStatus] = useState('');
  const [capasSeverity, setCapasSeverity] = useState('');
  const [capasOverdueOnly, setCapasOverdueOnly] = useState(false);
  const [capasLoading, setCapasLoading] = useState(false);
  const [capasTick, setCapasTick] = useState(0);

  // Modals
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [requestModalType, setRequestModalType] = useState<
    'Issue' | 'ChangeRequest'
  >('Issue');
  const [capaModalOpen, setCapaModalOpen] = useState(false);
  const [capaPreselectedIssues, setCapaPreselectedIssues] = useState<
    SupportIssueDto[]
  >([]);
  const [archiveTarget, setArchiveTarget] = useState<{
    id: string;
    label: string;
  } | null>(null);

  // Fetch Issues or Change Requests
  React.useEffect(() => {
    if (!canView || activeTab === 'capas') return;
    let active = true;
    const reqType = activeTab === 'issues' ? 'Issue' : 'ChangeRequest';

    capaApi
      .listIssues({
        page,
        limit,
        requestType: reqType,
        search: search.trim() || undefined,
        serviceType: serviceTypeFilter || undefined,
        category: activeTab === 'issues' ? categoryFilter || undefined : undefined,
        changeType:
          activeTab === 'changeRequests' ? changeTypeFilter || undefined : undefined,
        status: statusFilter || undefined,
        severity: activeTab === 'issues' ? severityFilter || undefined : undefined,
        priority:
          activeTab === 'changeRequests' ? priorityFilter || undefined : undefined,
        isArchived: showArchived,
      })
      .then((res) => {
        if (!active) return;
        setRows(res.data ?? []);
        setRowsTotal(res.meta?.total ?? 0);
      })
      .catch((err) => {
        if (active) reportError(err, 'Failed to load requests.');
      })
      .finally(() => {
        if (active) setListLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    canView,
    activeTab,
    page,
    limit,
    search,
    serviceTypeFilter,
    categoryFilter,
    changeTypeFilter,
    statusFilter,
    severityFilter,
    priorityFilter,
    showArchived,
    tick,
    reportError,
  ]);

  // Fetch CAPAs
  React.useEffect(() => {
    if (!canView || activeTab !== 'capas') return;
    let active = true;

    capaApi
      .listCapas({
        page: capasPage,
        limit: capasLimit,
        serviceType: capasServiceType || undefined,
        category: capasCategory || undefined,
        status: capasStatus || undefined,
        severity: capasSeverity || undefined,
        overdue: capasOverdueOnly ? true : undefined,
      })
      .then((res) => {
        if (!active) return;
        setCapas(res.data ?? []);
        setCapasTotal(res.meta?.total ?? 0);
      })
      .catch((err) => {
        if (active) reportError(err, 'Failed to load CAPAs.');
      })
      .finally(() => {
        if (active) setCapasLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    canView,
    activeTab,
    capasPage,
    capasLimit,
    capasServiceType,
    capasCategory,
    capasStatus,
    capasSeverity,
    capasOverdueOnly,
    capasTick,
    reportError,
  ]);

  if (!canView) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-lost)]/10 text-[var(--status-lost)]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          Access Restricted
        </h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          You do not have permission to view CR &amp; CAPA.
        </p>
      </div>
    );
  }

  const switchTab = (next: CapaTab) => {
    setActiveTab(next);
    setPage(1);
    setStatusFilter('');
    setSelectedIssueIds([]);
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    try {
      await capaApi.archiveIssue(archiveTarget.id);
      reportSuccess('Record archived');
      setTick((t) => t + 1);
      setArchiveTarget(null);
    } catch (err) {
      reportError(err, 'Failed to archive record.');
    }
  };

  const handleRestore = async (row: SupportIssueDto) => {
    try {
      await capaApi.restoreIssue(row.id);
      reportSuccess('Record restored');
      setTick((t) => t + 1);
    } catch (err) {
      reportError(err, 'Failed to restore record.');
    }
  };

  const toggleSelectIssue = (id: string) => {
    setSelectedIssueIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const issueColumns: TableColumn<SupportIssueDto>[] = [
    {
      key: 'select',
      header: '',
      render: (row) => (
        <input
          type="checkbox"
          aria-label={`Select issue ${row.issueNumber}`}
          checked={selectedIssueIds.includes(row.id)}
          onChange={() => toggleSelectIssue(row.id)}
          disabled={Boolean(row.capaId) || row.isArchived}
          className="h-3.5 w-3.5 rounded border-[var(--border)]"
        />
      ),
    },
    {
      key: 'issueNumber',
      header: 'Issue #',
      render: (row) => (
        <Link
          href={`/capa/issues/${row.id}`}
          className="font-medium text-[var(--accent)] hover:underline"
        >
          {row.issueNumber}
        </Link>
      ),
    },
    {
      key: 'title',
      header: 'Summary',
      render: (row) => (
        <div className="max-w-xs truncate text-[var(--text-primary)]">
          {row.title}
        </div>
      ),
    },
    {
      key: 'companyName',
      header: 'Client',
      render: (row) => row.companyName ?? '—',
    },
    {
      key: 'serviceType',
      header: 'Service Type',
      render: (row) => row.serviceType ?? '—',
    },
    {
      key: 'category',
      header: 'Category',
      render: (row) => categoryLabel(row.category),
    },
    {
      key: 'severity',
      header: 'Severity',
      render: (row) => (
        <span
          className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${severityBadgeClasses(
            row.severity
          )}`}
        >
          {row.severity ?? '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <span
          className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusBadgeClasses(
            row.status
          )}`}
        >
          {row.status}
        </span>
      ),
    },
    {
      key: 'capaNumber',
      header: 'CAPA',
      render: (row) =>
        row.capaId && row.capaNumber ? (
          <Link
            href={`/capa/capas/${row.capaId}`}
            className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--accent)] hover:underline"
          >
            {row.capaNumber}
          </Link>
        ) : (
          <span className="text-[var(--text-muted)]">—</span>
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex items-center gap-1">
          {canDelete && !row.isArchived && (
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Archive ${row.issueNumber}`}
              icon={<Archive className="h-3.5 w-3.5" />}
              onClick={() =>
                setArchiveTarget({ id: row.id, label: row.issueNumber })
              }
            />
          )}
          {canDelete && row.isArchived && (
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Restore ${row.issueNumber}`}
              icon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={() => handleRestore(row)}
            />
          )}
        </div>
      ),
    },
  ];

  const crColumns: TableColumn<SupportIssueDto>[] = [
    {
      key: 'issueNumber',
      header: 'CR #',
      render: (row) => (
        <Link
          href={`/capa/issues/${row.id}`}
          className="font-medium text-[var(--accent)] hover:underline"
        >
          {row.issueNumber}
        </Link>
      ),
    },
    {
      key: 'title',
      header: 'Summary',
      render: (row) => (
        <div className="max-w-xs truncate text-[var(--text-primary)]">
          {row.title}
        </div>
      ),
    },
    {
      key: 'companyName',
      header: 'Client',
      render: (row) => row.companyName ?? '—',
    },
    {
      key: 'serviceType',
      header: 'Service Type',
      render: (row) => row.serviceType ?? '—',
    },
    {
      key: 'changeType',
      header: 'Change Type',
      render: (row) => changeTypeLabel(row.changeType),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (row) => (
        <span
          className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${severityBadgeClasses(
            row.priority
          )}`}
        >
          {row.priority ?? '—'}
        </span>
      ),
    },
    {
      key: 'billable',
      header: 'Billable',
      render: (row) => (row.billable ? 'Yes' : 'No'),
    },
    {
      key: 'neededByDate',
      header: 'Needed By',
      render: (row) =>
        row.neededByDate
          ? formatDateTime(row.neededByDate, workspace.timeZone).split(',')[0]
          : '—',
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <span
          className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusBadgeClasses(
            row.status
          )}`}
        >
          {row.status}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex items-center gap-1">
          {canDelete && !row.isArchived && (
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Archive ${row.issueNumber}`}
              icon={<Archive className="h-3.5 w-3.5" />}
              onClick={() =>
                setArchiveTarget({ id: row.id, label: row.issueNumber })
              }
            />
          )}
          {canDelete && row.isArchived && (
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Restore ${row.issueNumber}`}
              icon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={() => handleRestore(row)}
            />
          )}
        </div>
      ),
    },
  ];

  const capaColumns: TableColumn<CapaDto>[] = [
    {
      key: 'capaNumber',
      header: 'CAPA #',
      render: (row) => (
        <Link
          href={`/capa/capas/${row.id}`}
          className="font-medium text-[var(--accent)] hover:underline"
        >
          {row.capaNumber}
        </Link>
      ),
    },
    {
      key: 'title',
      header: 'Title',
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="max-w-xs truncate text-[var(--text-primary)]">
            {row.title}
          </span>
          {row.recurrenceCount > 0 && (
            <span className="shrink-0 rounded-full border border-red-200 bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
              Recurred x{row.recurrenceCount}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'serviceType',
      header: 'Service Type',
      render: (row) => row.serviceType ?? '—',
    },
    {
      key: 'category',
      header: 'Category',
      render: (row) => categoryLabel(row.category),
    },
    {
      key: 'severity',
      header: 'Severity',
      render: (row) => (
        <span
          className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${severityBadgeClasses(
            row.severity
          )}`}
        >
          {row.severity}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <span
          className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusBadgeClasses(
            row.status
          )}`}
        >
          {CAPA_STATUS_LABELS[row.status]}
        </span>
      ),
    },
    {
      key: 'issueCount',
      header: 'Issues',
      render: (row) => row.issueCount ?? 0,
    },
    {
      key: 'affectedCompanies',
      header: 'Clients',
      render: (row) => row.affectedCompanies ?? 0,
    },
    {
      key: 'actionsCount',
      header: 'Open / Overdue',
      render: (row) => (
        <span>
          {row.openActions ?? 0}
          {(row.overdueActions ?? 0) > 0 && (
            <span className="ml-1 font-semibold text-red-600">
              ({row.overdueActions} overdue)
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'ownerName',
      header: 'Owner',
      render: (row) => row.ownerName ?? '—',
    },
  ];

  const handleCreateCapaFromSelected = () => {
    const selected = rows.filter((i) => selectedIssueIds.includes(i.id));
    setCapaPreselectedIssues(selected);
    setCapaModalOpen(true);
  };

  return (
    <ErrorBoundary>
      <div className="space-y-5">
        <PageHeader
          title="CR & CAPA"
          subtitle="Track client issues, change requests and corrective/preventive actions."
          secondarySlot={
            <Button
              variant="secondary"
              size="sm"
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => {
                clearBannerError();
                if (activeTab === 'capas') setCapasTick((t) => t + 1);
                else setTick((t) => t + 1);
              }}
            >
              Refresh
            </Button>
          }
          primaryAction={
            activeTab === 'issues' && canCreate ? (
              <Button
                variant="primary"
                size="sm"
                icon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  setRequestModalType('Issue');
                  setRequestModalOpen(true);
                }}
              >
                New Issue
              </Button>
            ) : activeTab === 'changeRequests' && canCreate ? (
              <Button
                variant="primary"
                size="sm"
                icon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  setRequestModalType('ChangeRequest');
                  setRequestModalOpen(true);
                }}
              >
                New Change Request
              </Button>
            ) : activeTab === 'capas' && canCreate ? (
              <Button
                variant="primary"
                size="sm"
                icon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  setCapaPreselectedIssues([]);
                  setCapaModalOpen(true);
                }}
              >
                New CAPA
              </Button>
            ) : undefined
          }
        />

        {bannerError && (
          <div className="flex items-start justify-between gap-2 rounded-[var(--radius-sm)] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{bannerError}</span>
            </div>
            <button
              type="button"
              onClick={clearBannerError}
              className="text-red-600 underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* 3 tabs: Issues | Change Requests | CAPAs */}
        <div className="flex gap-1 border-b border-[var(--border)]">
          {(
            [
              { key: 'issues', label: 'Issues' },
              { key: 'changeRequests', label: 'Change Requests' },
              { key: 'capas', label: 'CAPAs' },
            ] as Array<{ key: CapaTab; label: string }>
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => switchTab(tab.key)}
              className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
                activeTab === tab.key
                  ? 'border-[var(--accent)] text-[var(--accent)]'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* ISSUES / CHANGE REQUESTS TABS */}
        {(activeTab === 'issues' || activeTab === 'changeRequests') && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
              <Input
                id="cr-capa-search"
                name="search"
                placeholder={
                  activeTab === 'issues'
                    ? 'Search ISS #, summary...'
                    : 'Search CR #, summary...'
                }
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
              <Select
                id="cr-capa-service-filter"
                name="serviceType"
                aria-label="Filter by service type"
                value={serviceTypeFilter}
                onChange={(e) => {
                  setServiceTypeFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Service Types</option>
                {serviceTypes.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </Select>
              {activeTab === 'issues' ? (
                <Select
                  id="issues-category-filter"
                  name="category"
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All Categories</option>
                  {ISSUE_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </Select>
              ) : (
                <Select
                  id="cr-type-filter"
                  name="changeType"
                  aria-label="Filter by change type"
                  value={changeTypeFilter}
                  onChange={(e) => {
                    setChangeTypeFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All Change Types</option>
                  {CHANGE_TYPES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </Select>
              )}
              <Select
                id="cr-capa-status-filter"
                name="status"
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Statuses</option>
                {(activeTab === 'issues'
                  ? ['Open', 'Triaged', 'InProgress', 'Resolved', 'Closed', 'Reopened']
                  : [
                      'Submitted',
                      'UnderReview',
                      'Approved',
                      'Rejected',
                      'InProgress',
                      'Completed',
                      'Closed',
                    ]
                ).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </Select>
              {activeTab === 'issues' ? (
                <Select
                  id="issues-severity-filter"
                  name="severity"
                  aria-label="Filter by severity"
                  value={severityFilter}
                  onChange={(e) => {
                    setSeverityFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All Severities</option>
                  {['Low', 'Medium', 'High', 'Critical'].map((sev) => (
                    <option key={sev} value={sev}>
                      {sev}
                    </option>
                  ))}
                </Select>
              ) : (
                <Select
                  id="cr-priority-filter"
                  name="priority"
                  aria-label="Filter by priority"
                  value={priorityFilter}
                  onChange={(e) => {
                    setPriorityFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All Priorities</option>
                  {['Low', 'Normal', 'High', 'Urgent'].map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </Select>
              )}
              <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <input
                  id="cr-capa-archived-toggle"
                  name="isArchived"
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => {
                    setShowArchived(e.target.checked);
                    setPage(1);
                  }}
                />
                Show Archived
              </label>
            </div>

            {activeTab === 'issues' && selectedIssueIds.length > 0 && canCreate && (
              <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--accent)]/30 bg-[var(--accent)]/5 px-3 py-2 text-xs">
                <span>
                  {selectedIssueIds.length} issue(s) selected for CAPA creation.
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setSelectedIssueIds([])}
                  >
                    Clear
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={handleCreateCapaFromSelected}
                  >
                    Create CAPA from Selected
                  </Button>
                </div>
              </div>
            )}

            {listLoading ? (
              <div className="space-y-2 py-4">
                <div className="h-10 animate-pulse rounded bg-[var(--surface-subtle)]" />
                <div className="h-10 animate-pulse rounded bg-[var(--surface-subtle)]" />
              </div>
            ) : rows.length === 0 ? (
              <EmptyState
                title={
                  activeTab === 'issues'
                    ? 'No client issues found'
                    : 'No change requests found'
                }
                description="Create a new entry or adjust your active filters."
              />
            ) : (
              <>
                <Table<SupportIssueDto>
                  columns={activeTab === 'issues' ? issueColumns : crColumns}
                  data={rows}
                  rowKey={(row) => row.id}
                />
                <Pagination
                  page={page}
                  totalItems={rowsTotal}
                  pageSize={limit}
                  onPageChange={setPage}
                  onPageSizeChange={(size) => {
                    setLimit(size);
                    setPage(1);
                  }}
                />
              </>
            )}
          </div>
        )}

        {/* CAPAS TAB */}
        {activeTab === 'capas' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
              <Select
                id="capas-service-type-filter"
                name="serviceType"
                aria-label="Filter CAPAs by service type"
                value={capasServiceType}
                onChange={(e) => {
                  setCapasServiceType(e.target.value);
                  setCapasPage(1);
                }}
              >
                <option value="">All Service Types</option>
                {serviceTypes.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </Select>
              <Select
                id="capas-category-filter"
                name="category"
                aria-label="Filter CAPAs by category"
                value={capasCategory}
                onChange={(e) => {
                  setCapasCategory(e.target.value);
                  setCapasPage(1);
                }}
              >
                <option value="">All Categories</option>
                {ISSUE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </Select>
              <Select
                id="capas-status-filter"
                name="status"
                aria-label="Filter CAPAs by status"
                value={capasStatus}
                onChange={(e) => {
                  setCapasStatus(e.target.value);
                  setCapasPage(1);
                }}
              >
                <option value="">All Statuses</option>
                {Object.entries(CAPA_STATUS_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
              <Select
                id="capas-severity-filter"
                name="severity"
                aria-label="Filter CAPAs by severity"
                value={capasSeverity}
                onChange={(e) => {
                  setCapasSeverity(e.target.value);
                  setCapasPage(1);
                }}
              >
                <option value="">All Severities</option>
                {['Low', 'Medium', 'High', 'Critical'].map((sev) => (
                  <option key={sev} value={sev}>
                    {sev}
                  </option>
                ))}
              </Select>
              <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <input
                  id="capas-overdue-toggle"
                  name="overdue"
                  type="checkbox"
                  checked={capasOverdueOnly}
                  onChange={(e) => {
                    setCapasOverdueOnly(e.target.checked);
                    setCapasPage(1);
                  }}
                />
                Overdue only
              </label>
            </div>

            {capasLoading ? (
              <div className="space-y-2 py-4">
                <div className="h-10 animate-pulse rounded bg-[var(--surface-subtle)]" />
                <div className="h-10 animate-pulse rounded bg-[var(--surface-subtle)]" />
              </div>
            ) : capas.length === 0 ? (
              <EmptyState
                title="No CAPAs found"
                description="Group recurring client issues into a Corrective & Preventive Action."
              />
            ) : (
              <>
                <Table<CapaDto>
                  columns={capaColumns}
                  data={capas}
                  rowKey={(row) => row.id}
                />
                <Pagination
                  page={capasPage}
                  totalItems={capasTotal}
                  pageSize={capasLimit}
                  onPageChange={setCapasPage}
                  onPageSizeChange={(size) => {
                    setCapasLimit(size);
                    setCapasPage(1);
                  }}
                />
              </>
            )}
          </div>
        )}

        {/* Modals */}
        <RequestFormModal
          open={requestModalOpen}
          defaultType={requestModalType}
          onClose={() => setRequestModalOpen(false)}
          onCreated={(created) => {
            reportSuccess(`${created.issueNumber} created`);
            router.push(`/capa/issues/${created.id}`);
          }}
        />

        <CapaFormModal
          open={capaModalOpen}
          preselectedIssues={capaPreselectedIssues}
          onClose={() => setCapaModalOpen(false)}
          onCreated={(capa) => {
            reportSuccess(`CAPA ${capa.capaNumber} created`);
            setSelectedIssueIds([]);
            setTick((t) => t + 1);
            setCapasTick((t) => t + 1);
            router.push(`/capa/capas/${capa.id}`);
          }}
        />

        <ArchiveConfirmModal
          isOpen={Boolean(archiveTarget)}
          entityType="Request"
          entityName={archiveTarget?.label ?? ''}
          isCurrentlyArchived={false}
          onClose={() => setArchiveTarget(null)}
          onConfirm={() => void handleConfirmArchive()}
        />
      </div>
    </ErrorBoundary>
  );
}

export default function CapaPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-[var(--text-muted)]">
          Loading CR &amp; CAPA...
        </div>
      }
    >
      <CapaPageContent />
    </Suspense>
  );
}
