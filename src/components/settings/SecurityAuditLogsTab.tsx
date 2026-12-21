'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { Pagination } from '@/components/shared/Pagination';
import { formatDateTime } from '@/lib/formatters';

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

function stringifySnippet(val: unknown): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'string') return val;
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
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
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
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

  useEffect(() => {
    if (!canViewAudit) return;
    let active = true;

    auditApi
      .listLogs({
        page,
        limit: pageSize,
        actionCategory: actionCategory || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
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
  }, [canViewAudit, page, pageSize, actionCategory, dateFrom, dateTo, reloadTick]);

  // Debounced entity search for explorer
  useEffect(() => {
    if (!canViewAudit) return;
    const q = searchQuery.trim();
    if (q.length < 2) {
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      setSearching(true);
      auditApi
        .searchEntities(entityType, q)
        .then((res) => {
          if (active) setSearchResults(res);
        })
        .catch(() => {
          if (active) setSearchResults([]);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [canViewAudit, entityType, searchQuery]);

  const handleSelectEntity = (entity: AuditSearchEntityDto) => {
    setSelectedEntity(entity);
    setTimeline([]);
    setTimelineError(null);
    setTimelineLoading(true);
    auditApi
      .getExplorer(entityType, entity.id)
      .then((events) => {
        setTimeline(events);
      })
      .catch((err) => {
        setTimelineError(
          err instanceof ApiError
            ? err.message
            : 'Failed to load entity activity timeline.'
        );
      })
      .finally(() => {
        setTimelineLoading(false);
      });
  };

  const reload = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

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
        render: (log) => (
          <span className="block max-w-[260px] truncate text-[11px] font-mono text-[var(--text-muted)]">
            {stringifySnippet(log.newValue)}
          </span>
        ),
      },
    ],
    [workspace.timeZone]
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
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
                setIsLoading(true);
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
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
                setIsLoading(true);
              }}
              className="h-9 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px]"
            />
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-[13px] text-[var(--status-lost)]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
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
                  {res.subLabel && (
                    <span className="ml-1.5 text-[11px] text-[var(--text-muted)]">
                      ({res.subLabel})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {timelineError && (
          <div className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-3 py-2 text-[12px] text-[var(--status-lost)]">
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
        ) : selectedEntity ? (
          timeline.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">
              No timeline events found for {selectedEntity.label}.
            </p>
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
                      {evt.summary}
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
    </div>
  );
}
