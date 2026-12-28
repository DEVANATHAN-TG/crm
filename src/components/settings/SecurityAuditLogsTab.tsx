'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Download,
  Lock,
  RefreshCw,
  Search,
  Shield,
} from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import {
  hasAction,
  hasAuthority,
  selectCurrentPermissions,
} from '@/store/rbac';
import { ApiError } from '@/lib/api/client';
import {
  auditApi,
  AuditEntityType,
  AuditExplorerEventDto,
  AuditLogDto,
  AuditSearchEntityDto,
} from '@/lib/api/audit';
import {
  Button,
  Input,
  Select,
  StatusDot,
  StatusDotTone,
  Table,
  TableColumn,
  useToast,
} from '@/components/ui';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { Pagination } from '@/components/shared/Pagination';
import { useDateRangeFilter } from '@/hooks/useDateRangeFilter';
import { formatDateTime } from '@/lib/formatters';
import { formatChangeSummary } from '@/lib/auditSummary';

const ACTION_CATEGORIES = [
  { value: '', label: 'All Categories' },
  { value: 'AUTH', label: 'Auth & Accounts' },
  { value: 'PERMISSION', label: 'Permissions & Hierarchy' },
  { value: 'LEAD', label: 'Leads' },
  { value: 'COMPANY', label: 'Companies' },
  { value: 'CONTACT', label: 'Contacts' },
  { value: 'DEAL', label: 'Deals' },
  { value: 'TASK', label: 'Tasks' },
  { value: 'PIPELINE', label: 'Pipelines' },
  { value: 'EXPORT', label: 'Data Export' },
  { value: 'WORKSPACE', label: 'Workspace Settings' },
];

function escapeCsvCell(value: unknown): string {
  const raw =
    value === null || value === undefined
      ? ''
      : typeof value === 'string'
      ? value
      : JSON.stringify(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

function getActionTone(action: string): StatusDotTone {
  const upper = action.toUpperCase();
  if (upper.includes('ARCHIVE') || upper.includes('DELETE') || upper.includes('LOST')) {
    return 'lost';
  }
  if (upper.includes('CREATE') || upper.includes('WON') || upper.includes('RESTORE')) {
    return 'won';
  }
  if (upper.includes('PERMISSION') || upper.includes('EXPORT')) {
    return 'proposal';
  }
  return 'qualified';
}

export function SecurityAuditLogsTab() {
  const { toast } = useToast();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);

  const canViewAudit =
    hasAuthority(permissions, 'View Security Audit Logs') &&
    hasAction(permissions, 'Settings', 'View');

  // Ledger state
  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [actionCategory, setActionCategory] = useState('');
  const {
    draftFrom: dateFrom,
    draftTo: dateTo,
    appliedFrom: appliedDateFrom,
    appliedTo: appliedDateTo,
    validationError: dateRangeError,
    setFrom: setDateFrom,
    setTo: setDateTo,
    apply: applyDateRange,
  } = useDateRangeFilter(workspace.timeZone, { defaultToWorkspaceRange: false });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Explorer state
  const [entityType, setEntityType] = useState<AuditEntityType>('Lead');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<AuditSearchEntityDto[]>(
    []
  );
  const [searching, setSearching] = useState(false);
  const [selectedEntity, setSelectedEntity] =
    useState<AuditSearchEntityDto | null>(null);
  const [timeline, setTimeline] = useState<AuditExplorerEventDto[]>([]);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineError, setTimelineError] = useState<string | null>(null);
  const [timelineForbidden, setTimelineForbidden] = useState(false);
  const explorerAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!canViewAudit || dateRangeError) return;
    let active = true;

    auditApi
      .listLogs({
        page,
        limit: pageSize,
        actionCategory: actionCategory || undefined,
        dateFrom: appliedDateFrom || undefined,
        dateTo: appliedDateTo || undefined,
      })
      .then((res) => {
        if (!active) return;
        setLogs(res.items);
        setTotal(res.meta.total);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.message
            : 'Failed to load security audit logs.'
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [canViewAudit, page, pageSize, actionCategory, appliedDateFrom, appliedDateTo, dateRangeError, reloadTick]);

  // Debounced entity search for explorer
  useEffect(() => {
    if (!canViewAudit) return;
    const q = searchQuery.trim();
    if (q.length < 2) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearching(true);
      auditApi
        .searchEntities(entityType, q, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) setSearchResults(res);
        })
        .catch(() => {
          if (!controller.signal.aborted) setSearchResults([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 300);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [canViewAudit, entityType, searchQuery]);

  useEffect(() => {
    return () => {
      explorerAbortRef.current?.abort();
    };
  }, []);

  const handleSelectEntity = (entity: AuditSearchEntityDto) => {
    explorerAbortRef.current?.abort();
    const controller = new AbortController();
    explorerAbortRef.current = controller;

    setSelectedEntity(entity);
    setTimeline([]);
    setTimelineError(null);
    setTimelineForbidden(false);
    setTimelineLoading(true);
    auditApi
      .getExplorer(entityType, entity.id, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setTimeline(res.events);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (err instanceof ApiError && err.status === 403) {
          setTimelineForbidden(true);
        } else {
          setTimelineError(
            err instanceof ApiError
              ? err.message
              : 'Failed to load entity activity timeline.'
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setTimelineLoading(false);
        }
      });
  };

  const reload = useCallback(() => {
    applyDateRange();
    if (!dateRangeError) {
      setIsLoading(true);
      setError(null);
      setReloadTick((t) => t + 1);
    }
  }, [applyDateRange, dateRangeError]);

  const handleExportCsv = () => {
    if (logs.length === 0) return;
    const headers = [
      'Timestamp (UTC)',
      'Action',
      'Actor',
      'Target Collection',
      'Target ID',
      'Previous Value',
      'New Value',
    ];
    const rows = logs.map((log) =>
      [
        escapeCsvCell(log.createdAt),
        escapeCsvCell(log.action),
        escapeCsvCell(log.actor?.fullName || log.actor?.email || log.actorId),
        escapeCsvCell(log.targetCollection),
        escapeCsvCell(log.targetId ?? ''),
        escapeCsvCell(log.previousValue),
        escapeCsvCell(log.newValue),
      ].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `security-audit-logs-page-${page}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast({
      variant: 'success',
      title: 'CSV exported',
      description: `Exported ${logs.length} audit log row(s).`,
    });
  };

  const columns: TableColumn<AuditLogDto>[] = useMemo(
    () => [
      {
        key: 'createdAt',
        header: 'Timestamp',
        render: (log) => (
          <span className="text-[12px] tabular-nums text-[var(--text-secondary)]">
            {formatDateTime(log.createdAt, workspace.timeZone)}
          </span>
        ),
      },
      {
        key: 'action',
        header: 'Action',
        render: (log) => (
          <StatusDot status={log.action} tone={getActionTone(log.action)} />
        ),
      },
      {
        key: 'actor',
        header: 'Actor',
        render: (log) => (
          <span className="text-[12px] font-medium text-[var(--text-primary)]">
            {log.actor?.fullName || log.actor?.email || log.actorId}
          </span>
        ),
      },
      {
        key: 'target',
        header: 'Target',
        render: (log) => (
          <span className="text-[12px] text-[var(--text-secondary)]">
            {log.targetCollection}
            {log.targetId ? ` (${log.targetId.slice(-6)})` : ''}
          </span>
        ),
      },
      {
        key: 'diff',
        header: 'Details',
        render: (log) => {
          const summary = formatChangeSummary({
            actionType: log.action,
            previousValue: log.previousValue,
            newValue: log.newValue,
            currencyCode: workspace.currencyCode,
            timeZone: workspace.timeZone,
          });
          return (
            <span
              title={summary}
              className="block max-w-[280px] truncate text-[12px] text-[var(--text-secondary)]"
            >
              {summary}
            </span>
          );
        },
      },
    ],
    [workspace.currencyCode, workspace.timeZone]
  );

  if (!canViewAudit) {
    return (
      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-6 py-12 text-center">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--status-lost)]/10 text-[var(--status-lost)]">
          <Lock className="h-5 w-5" />
        </div>
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
          Access Restricted
        </h3>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Requires both &ldquo;View Security Audit Logs&rdquo; authority and
          Settings View permission.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Audit Ledger */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[var(--accent)]" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Security Audit Ledger
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Immutable workspace audit trail (append-only).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportCsv}
              disabled={logs.length === 0}
              icon={<Download className="h-3.5 w-3.5" />}
            >
              Export CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={reload}
              icon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-3">
          <Select
            id="audit-category"
            name="actionCategory"
            label="Category"
            value={actionCategory}
            onChange={(e) => {
              setActionCategory(e.target.value);
              setPage(1);
              setIsLoading(true);
            }}
          >
            {ACTION_CATEGORIES.map((c) => (
              <option key={c.value || 'all'} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>

          <div className="space-y-1">
            <label
              htmlFor="audit-from"
              className="block text-[11px] font-medium text-[var(--text-muted)]"
            >
              From
            </label>
            <input
              id="audit-from"
              name="audit-from"
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
                if (!dateTo || e.target.value <= dateTo) setIsLoading(true);
              }}
              onInput={(e) => {
                const val = e.currentTarget.value;
                setDateFrom(val);
                setPage(1);
                if (!dateTo || val <= dateTo) setIsLoading(true);
              }}
              className="h-9 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px]"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="audit-to"
              className="block text-[11px] font-medium text-[var(--text-muted)]"
            >
              To
            </label>
            <input
              id="audit-to"
              name="audit-to"
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
                if (!dateFrom || dateFrom <= e.target.value) setIsLoading(true);
              }}
              onInput={(e) => {
                const val = e.currentTarget.value;
                setDateTo(val);
                setPage(1);
                if (!dateFrom || dateFrom <= val) setIsLoading(true);
              }}
              className="h-9 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px]"
            />
          </div>
        </div>

        {(dateRangeError || error) && (
          <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-[13px] text-[var(--status-lost)]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{dateRangeError || error}</span>
          </div>
        )}

        {isLoading ? (
          <div className="h-64 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)]" />
        ) : logs.length === 0 ? (
          <EmptyState
            icon={Shield}
            title="No audit logs found"
            description="No audit entries match the selected filters."
          />
        ) : (
          <div className="space-y-3">
            <Table
              columns={columns}
              data={logs}
              rowKey={(log) => log.id ?? log._id ?? `${log.createdAt}-${log.action}`}
            />
            <Pagination
              page={page}
              pageSize={pageSize}
              totalItems={total}
              onPageChange={(p) => {
                setPage(p);
                setIsLoading(true);
              }}
              onPageSizeChange={(limit) => {
                setPageSize(limit);
                setPage(1);
                setIsLoading(true);
              }}
            />
          </div>
        )}
      </section>

      {/* Entity Activity Explorer */}
      <ErrorBoundary title="Entity Activity Explorer encountered an error">
      <section className="space-y-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[var(--accent)]" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Entity Activity Explorer
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Search a record to view its unified read-only audit, history, task,
              interaction, and alert timeline.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Select
            id="audit-entity-type"
            name="entityType"
            label="Entity Type"
            value={entityType}
            onChange={(e) => {
              setEntityType(e.target.value as AuditEntityType);
              setSearchQuery('');
              setSearchResults([]);
              setSelectedEntity(null);
              setTimeline([]);
              setTimelineError(null);
            }}
          >
            <option value="Lead">Lead</option>
            <option value="Company">Company</option>
            <option value="Deal">Deal</option>
            <option value="Employee">Employee</option>
            <option value="Issue">Issue</option>
            <option value="Capa">CAPA</option>
          </Select>

          <div className="sm:col-span-2">
            <label
              htmlFor="explorer-search"
              className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
            >
              Search {entityType}
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <Input
                id="explorer-search"
                name="explorer-search"
                value={searchQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchQuery(val);
                  if (val.trim().length < 2) setSearchResults([]);
                }}
                placeholder={`Type at least 2 characters to search ${entityType.toLowerCase()}s...`}
                className="pl-8"
              />
            </div>
          </div>
        </div>

        {searching && (
          <p className="text-xs text-[var(--text-muted)]">Searching...</p>
        )}

        {searchResults.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {searchResults.map((res) => {
              const isSelected = selectedEntity?.id === res.id;
              return (
                <button
                  key={res.id}
                  type="button"
                  onClick={() => handleSelectEntity(res)}
                  className={`rounded-[var(--radius-sm)] border px-3 py-1.5 text-left text-[12px] transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent-subtle)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <span className="font-medium">{res.label}</span>
                  {(res.subtitle || res.subLabel) && (
                    <span className="ml-1.5 text-[11px] text-[var(--text-muted)]">
                      ({res.subtitle || res.subLabel})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {timelineForbidden && (
          <div className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 px-3 py-2.5 text-[12px] text-amber-900">
            <Lock className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Access Restricted: you do not have permission to view this
              record&apos;s activity timeline.
            </span>
          </div>
        )}

        {timelineError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-3 py-2 text-[12px] text-[var(--status-lost)]"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{timelineError}</span>
          </div>
        )}

        {timelineLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-14 animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-subtle)]"
              />
            ))}
          </div>
        ) : selectedEntity && !timelineForbidden && !timelineError ? (
          timeline.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No activity found"
              description={`No timeline events found for ${selectedEntity.label}.`}
            />
          ) : (
            <div className="divide-y divide-[var(--border)] rounded-[var(--radius-sm)] border border-[var(--border)]">
              {timeline.map((evt, idx) => (
                <div
                  key={`${evt.source}-${evt.at}-${idx}`}
                  className="px-4 py-3 text-[12px]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StatusDot
                        status={evt.action}
                        tone={getActionTone(evt.action)}
                      />
                      <span className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                        {evt.source}
                      </span>
                    </div>
                    <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                      {formatDateTime(evt.at, workspace.timeZone)}
                    </span>
                  </div>
                  {evt.summary && (
                    <p className="mt-1 text-[var(--text-secondary)]">
                      {formatChangeSummary({
                        actionType: evt.action,
                        newValue: evt.summary,
                        currencyCode: workspace.currencyCode,
                        timeZone: workspace.timeZone,
                      })}
                    </p>
                  )}
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Actor:{' '}
                    {typeof evt.actor === 'string'
                      ? evt.actor
                      : evt.actor?.fullName || evt.actor?.email || evt.actor?.id || 'System'}
                  </p>
                </div>
              ))}
            </div>
          )
        ) : null}
      </section>
      </ErrorBoundary>
    </div>
  );
}
