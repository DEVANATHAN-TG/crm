'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  FileText,
  Lock,
  Search,
  Shield,
} from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import {
  canAccessRecord,
  getSubordinateIds,
  hasAction,
  hasAuthority,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import { isNotificationActive } from '@/store/slices/notificationSlice';
import {
  Input,
  Select,
  StatusDot,
  StatusDotTone,
  Table,
  TableColumn,
} from '@/components/ui';
import { EmptyState } from '@/components/shared/EmptyState';
import { Pagination } from '@/components/shared/Pagination';
import { formatDateTime } from '@/lib/formatters';
import { ModuleKey, SecurityAuditLog } from '@/types/crm';

export type AuditActionCategory =
  | 'All'
  | 'Auth'
  | 'PermissionChange'
  | 'LeadConversion'
  | 'DealOutcome'
  | 'ArchiveRestore'
  | 'Export'
  | 'ConfigUpdate';

type ExplorerEntityType = 'Lead' | 'Employee' | 'Company' | 'Deal';

interface ExplorerTimelineEvent {
  id: string;
  timestamp: string;
  source:
    | 'Security Audit'
    | 'Entity History'
    | 'Task Activity'
    | 'Customer Interaction'
    | 'Active Alert (180d)';
  title: string;
  actorName: string;
  details: string;
  tone: StatusDotTone;
}

const ACTION_CATEGORIES: { value: AuditActionCategory; label: string }[] = [
  { value: 'All', label: 'All Categories' },
  { value: 'Auth', label: 'Auth & Accounts' },
  { value: 'PermissionChange', label: 'Permission & Hierarchy' },
  { value: 'LeadConversion', label: 'Lead Conversion' },
  { value: 'DealOutcome', label: 'Deal Outcome' },
  { value: 'ArchiveRestore', label: 'Archive & Restore' },
  { value: 'Export', label: 'Data Export' },
  { value: 'ConfigUpdate', label: 'Config Update' },
];

const ENTITY_TYPE_TO_MODULE: Record<ExplorerEntityType, ModuleKey> = {
  Lead: 'Leads',
  Employee: 'Employees',
  Company: 'Customers',
  Deal: 'Deals',
};

export function getAuditActionCategory(
  action: string
): Exclude<AuditActionCategory, 'All'> {
  const upper = action.toUpperCase();
  if (
    upper.includes('PERMISSION') ||
    upper.includes('HIERARCHY') ||
    upper.includes('AUTHORITY')
  ) {
    return 'PermissionChange';
  }
  if (
    upper.includes('AUTH') ||
    upper.includes('LOGIN') ||
    upper.includes('INVITE') ||
    upper.includes('ACTIVAT') ||
    upper.includes('DEACTIVAT') ||
    upper.includes('PASSWORD')
  ) {
    return 'Auth';
  }
  if (upper.includes('CONVERT')) {
    return 'LeadConversion';
  }
  if (
    upper.includes('DEAL') &&
    (upper.includes('WON') ||
      upper.includes('LOST') ||
      upper.includes('OUTCOME'))
  ) {
    return 'DealOutcome';
  }
  if (upper.includes('ARCHIVE') || upper.includes('RESTORE')) {
    return 'ArchiveRestore';
  }
  if (upper.includes('EXPORT')) {
    return 'Export';
  }
  return 'ConfigUpdate';
}

function getActionTone(
  category: Exclude<AuditActionCategory, 'All'>
): StatusDotTone {
  switch (category) {
    case 'Auth':
      return 'new';
    case 'PermissionChange':
      return 'negotiation';
    case 'LeadConversion':
      return 'won';
    case 'DealOutcome':
      return 'proposal';
    case 'ArchiveRestore':
      return 'lost';
    case 'Export':
      return 'muted';
    case 'ConfigUpdate':
      return 'qualified';
  }
}

function formatSummaryDetails(log: SecurityAuditLog): string {
  if (log.previousValue && log.newValue) {
    return `${log.previousValue} → ${log.newValue}`;
  }
  return log.newValue ?? log.previousValue ?? '—';
}

export function SecurityAuditLogsTab() {
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const employees = useAppSelector((s) => s.employees.employees);
  const reportingHierarchy = useAppSelector(
    (s) => s.employees.reportingHierarchy
  );
  const leads = useAppSelector((s) => s.crm.leads);
  const companies = useAppSelector((s) => s.crm.companies);
  const deals = useAppSelector((s) => s.crm.deals);
  const tasks = useAppSelector((s) => s.crm.tasks);
  const histories = useAppSelector((s) => s.crm.histories);
  const interactions = useAppSelector((s) => s.crm.interactions);
  const auditLogs = useAppSelector((s) => s.crm.auditLogs);
  const notifications = useAppSelector((s) => s.notifications.notifications);

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const canViewAuditAuthority = hasAuthority(
    permissions,
    'View Security Audit Logs'
  );

  const [viewMode, setViewMode] = useState<'ledger' | 'explorer'>('ledger');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] =
    useState<AuditActionCategory>('All');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [entityType, setEntityType] = useState<ExplorerEntityType>('Lead');
  const [selectedRecordId, setSelectedRecordId] = useState<string>('');

  const employeeMap = useMemo(() => {
    const map = new Map<string, { fullName: string; email: string }>();
    for (const emp of employees) {
      map.set(emp.id, { fullName: emp.fullName, email: emp.email });
    }
    return map;
  }, [employees]);

  const subordinateIds = useMemo(
    () => getSubordinateIds(currentUser.id, reportingHierarchy, employees),
    [currentUser.id, reportingHierarchy, employees]
  );

  const filteredLogs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return auditLogs.filter((log) => {
      const hasLogAccess =
        permissions.isWorkspaceOwner ||
        canViewAuditAuthority ||
        log.actorId === currentUser.id ||
        subordinateIds.includes(log.actorId);
      if (!hasLogAccess) {
        return false;
      }

      const category = getAuditActionCategory(log.action);
      if (categoryFilter !== 'All' && category !== categoryFilter) {
        return false;
      }

      if (!query) return true;

      const actor = employeeMap.get(log.actorId);
      const haystack = [
        log.id,
        log.actorId,
        actor?.fullName ?? '',
        actor?.email ?? '',
        log.action,
        log.targetCollection,
        log.targetId,
        log.previousValue ?? '',
        log.newValue ?? '',
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [
    auditLogs,
    permissions.isWorkspaceOwner,
    canViewAuditAuthority,
    currentUser.id,
    subordinateIds,
    categoryFilter,
    searchQuery,
    employeeMap,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedLogs = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredLogs.slice(start, start + pageSize);
  }, [filteredLogs, safePage, pageSize]);

  const explorerModule = ENTITY_TYPE_TO_MODULE[entityType];
  const hasEntityModuleView = hasAction(permissions, explorerModule, 'View');
  const canUseExplorer =
    entityType === 'Employee' ? true : hasEntityModuleView;

  const explorerRecords = useMemo(() => {
    if (!canUseExplorer) return [];
    if (entityType === 'Lead') {
      return leads
        .filter((l) =>
          canAccessRecord({
            permissions,
            currentUserId: currentUser.id,
            module: 'Leads',
            ownerId: l.createdBy,
            assignedToId: l.assignedEmployeeId,
            reportingHierarchy,
            employees,
          })
        )
        .map((l) => ({ id: l.id, label: `${l.fullName} (${l.leadStatus})` }));
    }
    if (entityType === 'Company') {
      return companies
        .filter((c) =>
          canAccessRecord({
            permissions,
            currentUserId: currentUser.id,
            module: 'Customers',
            ownerId: c.createdBy,
            assignedToId: c.assignedEmployeeId,
            reportingHierarchy,
            employees,
          })
        )
        .map((c) => ({ id: c.id, label: c.companyName }));
    }
    if (entityType === 'Deal') {
      return deals
        .filter((d) =>
          canAccessRecord({
            permissions,
            currentUserId: currentUser.id,
            module: 'Deals',
            ownerId: d.assignedEmployeeId,
            assignedToId: d.assignedEmployeeId,
            reportingHierarchy,
            employees,
          })
        )
        .map((d) => ({ id: d.id, label: `${d.dealName} (${d.closureStatus})` }));
    }
    return employees
      .filter(
        (e) =>
          !e.isArchived &&
          (permissions.isWorkspaceOwner ||
            canViewAuditAuthority ||
            e.id === currentUser.id ||
            subordinateIds.includes(e.id))
      )
      .map((e) => ({ id: e.id, label: `${e.fullName} (${e.email})` }));
  }, [
    canUseExplorer,
    entityType,
    leads,
    companies,
    deals,
    employees,
    permissions,
    currentUser.id,
    reportingHierarchy,
    canViewAuditAuthority,
    subordinateIds,
  ]);

  const effectiveRecordId = explorerRecords.some(
    (r) => r.id === selectedRecordId
  )
    ? selectedRecordId
    : explorerRecords[0]?.id ?? '';

  const explorerTimeline = useMemo((): ExplorerTimelineEvent[] => {
    if (!canUseExplorer || !effectiveRecordId) return [];
    const events: ExplorerTimelineEvent[] = [];
    const actorName = (id?: string) =>
      (id ? employeeMap.get(id)?.fullName : undefined) ?? id ?? 'System';

    for (const log of auditLogs) {
      const hasLogAccess =
        permissions.isWorkspaceOwner ||
        canViewAuditAuthority ||
        log.actorId === currentUser.id ||
        subordinateIds.includes(log.actorId);
      if (!hasLogAccess) continue;
      const matchesTarget =
        log.targetId === effectiveRecordId ||
        (entityType === 'Employee' && log.actorId === effectiveRecordId);
      if (!matchesTarget) continue;
      events.push({
        id: `audit_${log.id}`,
        timestamp: log.createdAt,
        source: 'Security Audit',
        title: log.action,
        actorName: actorName(log.actorId),
        details: formatSummaryDetails(log),
        tone: 'negotiation',
      });
    }

    for (const hist of histories) {
      const matches =
        (entityType !== 'Employee' &&
          hist.entityType === entityType &&
          hist.entityId === effectiveRecordId) ||
        (entityType === 'Employee' && hist.performedBy === effectiveRecordId);
      if (!matches) continue;
      events.push({
        id: `hist_${hist.id}`,
        timestamp: hist.createdAt,
        source: 'Entity History',
        title: `${hist.entityType}: ${hist.actionType}`,
        actorName: actorName(hist.performedBy),
        details:
          hist.previousValue && hist.newValue
            ? `${hist.previousValue} → ${hist.newValue}`
            : hist.newValue ?? hist.previousValue ?? '—',
        tone: 'qualified',
      });
    }

    for (const task of tasks) {
      const matches =
        (entityType !== 'Employee' &&
          task.relatedEntityType === entityType &&
          task.relatedEntityId === effectiveRecordId) ||
        (entityType === 'Employee' &&
          task.assignedEmployeeId === effectiveRecordId);
      if (!matches) continue;

      events.push({
        id: `task_created_${task.id}`,
        timestamp: task.createdAt,
        source: 'Task Activity',
        title: `Task Scheduled: ${task.taskTitle}`,
        actorName: actorName(task.assignedEmployeeId),
        details: `Priority: ${task.priority} · Status: ${task.status}`,
        tone: 'new',
      });

      if (task.lastReminderSentAt) {
        events.push({
          id: `task_reminded_${task.id}`,
          timestamp: task.lastReminderSentAt,
          source: 'Task Activity',
          title: `Reminder Dispatched: ${task.taskTitle}`,
          actorName: 'Reminder Scheduler',
          details:
            'Permanent lastReminderSentAt trace (survives 180-day notification expiry)',
          tone: 'proposal',
        });
      }

      if (task.completedAt) {
        events.push({
          id: `task_done_${task.id}`,
          timestamp: task.completedAt,
          source: 'Task Activity',
          title: `Task Completed: ${task.taskTitle}`,
          actorName: actorName(task.assignedEmployeeId),
          details: task.description ?? 'Marked Completed',
          tone: 'won',
        });
      }
    }

    for (const inter of interactions) {
      const matches =
        (entityType === 'Lead' &&
          inter.entityType === 'Lead' &&
          inter.entityId === effectiveRecordId) ||
        (entityType === 'Company' &&
          inter.entityType === 'Company' &&
          inter.entityId === effectiveRecordId) ||
        (entityType === 'Deal' && inter.dealId === effectiveRecordId) ||
        (entityType === 'Employee' && inter.performedBy === effectiveRecordId);
      if (!matches) continue;
      events.push({
        id: `inter_${inter.id}`,
        timestamp: inter.occurredAt,
        source: 'Customer Interaction',
        title: `${inter.channel} (${inter.direction})`,
        actorName: actorName(inter.performedBy),
        details: inter.summary,
        tone: 'won',
      });
    }

    if (entityType === 'Employee') {
      for (const notif of notifications) {
        if (
          notif.recipientEmployeeId === effectiveRecordId &&
          isNotificationActive(notif, now)
        ) {
          events.push({
            id: `notif_${notif.id}`,
            timestamp: notif.createdAt,
            source: 'Active Alert (180d)',
            title: notif.title,
            actorName: notif.isRead ? 'Read' : 'Unread',
            details: notif.message,
            tone: notif.isCritical ? 'lost' : 'muted',
          });
        }
      }
    }

    return events.sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [
    canUseExplorer,
    effectiveRecordId,
    entityType,
    auditLogs,
    histories,
    tasks,
    interactions,
    notifications,
    now,
    employeeMap,
    permissions.isWorkspaceOwner,
    canViewAuditAuthority,
    currentUser.id,
    subordinateIds,
  ]);

  const auditColumns: TableColumn<SecurityAuditLog>[] = [
    {
      key: 'timestamp',
      header: 'Timestamp',
      render: (log) => (
        <span className="whitespace-nowrap text-xs text-[var(--text-secondary)] tabular-nums">
          {formatDateTime(log.createdAt, workspace.timeZone)}
        </span>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (log) => {
        const actor = employeeMap.get(log.actorId);
        return (
          <div className="flex items-center gap-2">
            <Shield className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                {actor?.fullName ?? log.actorId}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {actor?.email ?? log.actorId}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'action',
      header: 'Action',
      render: (log) => {
        const category = getAuditActionCategory(log.action);
        const tone = getActionTone(category);
        return (
          <div className="flex flex-col items-start gap-0.5">
            <StatusDot status={log.action} tone={tone} />
            <span className="text-[11px] text-[var(--text-muted)]">
              {category}
            </span>
          </div>
        );
      },
    },
    {
      key: 'target',
      header: 'Target Record',
      render: (log) => (
        <div className="whitespace-nowrap text-xs">
          <span className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[var(--text-primary)]">
            {log.targetCollection}
          </span>
          <span className="mx-1 text-[var(--text-muted)]">/</span>
          <span className="font-mono text-[var(--text-secondary)]">
            {log.targetId}
          </span>
        </div>
      ),
    },
    {
      key: 'details',
      header: 'Summary Details',
      render: (log) => (
        <span className="block max-w-md truncate text-xs text-[var(--text-secondary)]">
          {formatSummaryDetails(log)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Unified Filter & Mode Toolbar */}
      <div className="space-y-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('ledger')}
              className={`inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'ledger'
                  ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              Security Audit
            </button>
            <button
              type="button"
              onClick={() => setViewMode('explorer')}
              className={`inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'explorer'
                  ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              Activity Explorer
            </button>
          </div>

          {viewMode === 'ledger' && (
            <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
              Showing {filteredLogs.length} of {auditLogs.length} entries
            </span>
          )}
        </div>

        {viewMode === 'explorer' ? (
          <div className="flex flex-wrap items-end gap-3 border-t border-[var(--border)] pt-3">
            <Select
              aria-label="Audit Explorer Entity Type"
              label="Entity Type"
              value={entityType}
              onChange={(e) => {
                setEntityType(e.target.value as ExplorerEntityType);
                setSelectedRecordId('');
              }}
              options={[
                { value: 'Lead', label: 'Lead' },
                { value: 'Employee', label: 'Employee' },
                { value: 'Company', label: 'Company' },
                { value: 'Deal', label: 'Deal' },
              ]}
              wrapperClassName="w-40"
            />

            {canUseExplorer && (
              <Select
                aria-label="Select Entity Record"
                label={`Scoped ${entityType} Record`}
                value={effectiveRecordId}
                onChange={(e) => setSelectedRecordId(e.target.value)}
                options={
                  explorerRecords.length === 0
                    ? [{ value: '', label: 'No accessible records' }]
                    : explorerRecords.map((rec) => ({
                        value: rec.id,
                        label: rec.label,
                      }))
                }
                wrapperClassName="min-w-[260px] flex-1"
              />
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 border-t border-[var(--border)] pt-3 sm:grid-cols-3">
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search actor, action, collection, record ID..."
              leftIcon={<Search className="h-4 w-4" />}
              wrapperClassName="sm:col-span-2"
            />

            <Select
              aria-label="Filter by Action Category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value as AuditActionCategory);
                setPage(1);
              }}
              options={ACTION_CATEGORIES}
            />
          </div>
        )}
      </div>

      {viewMode === 'explorer' ? (
        <div className="space-y-4">
          {!canUseExplorer ? (
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-xs text-[var(--text-secondary)]">
              You do not have <strong>{explorerModule}: View</strong> permission
              to inspect {entityType} records.
            </div>
          ) : explorerTimeline.length === 0 ? (
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-10 text-center text-xs text-[var(--text-muted)]">
              No unified activity events recorded for this {entityType}.
            </div>
          ) : (
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
              <div className="mb-4 flex items-center justify-between border-b border-[var(--border)] pb-3">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                  <Activity className="h-4 w-4 text-[var(--accent)]" />
                  Unified Chronological Timeline ({explorerTimeline.length}{' '}
                  events)
                </h3>
                <span className="text-xs text-[var(--text-muted)]">
                  Rendered in {workspace.timeZone}
                </span>
              </div>

              <div className="divide-y divide-[var(--border)]">
                {explorerTimeline.map((evt) => (
                  <div
                    key={evt.id}
                    className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <StatusDot status={evt.source} tone={evt.tone} />
                        <span className="text-xs font-semibold text-[var(--text-primary)]">
                          {evt.title}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {evt.details}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Actor: {evt.actorName}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-[var(--text-muted)] tabular-nums">
                      {formatDateTime(evt.timestamp, workspace.timeZone)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <Table
            data={paginatedLogs}
            columns={auditColumns}
            rowKey={(log) => log.id}
            emptyState={
              <EmptyState
                icon={FileText}
                title="No matching audit logs"
                description="Adjust your search query or action category."
              />
            }
          />
          {paginatedLogs.length > 0 && (
            <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
              <Pagination
                page={safePage}
                pageSize={pageSize}
                totalItems={filteredLogs.length}
                onPageChange={setPage}
                onPageSizeChange={(next) => {
                  setPageSize(next);
                  setPage(1);
                }}
                pageSizeOptions={[10, 25, 50, 100]}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
