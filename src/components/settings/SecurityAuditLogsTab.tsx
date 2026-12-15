'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Download,
  FileText,
  Lock,
  Search,
  Shield,
  ShieldAlert,
} from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import {
  canAccessRecord,
  hasAction,
  hasAuthority,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import { isNotificationActive } from '@/store/slices/notificationSlice';
import { StatusBadge } from '@/components/shared/StatusBadge';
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
  tone: 'indigo' | 'purple' | 'emerald' | 'amber' | 'rose' | 'sky' | 'slate';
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
): 'indigo' | 'purple' | 'emerald' | 'amber' | 'rose' | 'sky' | 'slate' {
  switch (category) {
    case 'Auth':
      return 'sky';
    case 'PermissionChange':
      return 'purple';
    case 'LeadConversion':
      return 'emerald';
    case 'DealOutcome':
      return 'amber';
    case 'ArchiveRestore':
      return 'rose';
    case 'Export':
      return 'slate';
    case 'ConfigUpdate':
      return 'indigo';
  }
}

function escapeCsvCell(value: string): string {
  const raw = value.replace(/\r?\n/g, ' ');
  const normalized = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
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
  const canExportAudit =
    hasAction(permissions, 'Settings', 'Export') || canViewAuditAuthority;

  const [viewMode, setViewMode] = useState<'ledger' | 'explorer'>('ledger');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] =
    useState<AuditActionCategory>('All');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Explorer state (Section 3.10.7)
  const [entityType, setEntityType] = useState<ExplorerEntityType>('Lead');
  const [selectedRecordId, setSelectedRecordId] = useState<string>('');

  const employeeMap = useMemo(() => {
    const map = new Map<string, { fullName: string; email: string }>();
    for (const emp of employees) {
      map.set(emp.id, { fullName: emp.fullName, email: emp.email });
    }
    return map;
  }, [employees]);

  const filteredLogs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return auditLogs.filter((log) => {
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Settings',
          ownerId: log.actorId,
          assignedToId: log.actorId,
          reportingHierarchy,
          employees,
        })
      ) {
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
    permissions,
    currentUser.id,
    reportingHierarchy,
    employees,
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

  // Section 3.10.7 Dual Gate check
  const explorerModule = ENTITY_TYPE_TO_MODULE[entityType];
  const hasEntityModuleView = hasAction(permissions, explorerModule, 'View');
  const canUseExplorer = canViewAuditAuthority && hasEntityModuleView;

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
      .filter((e) =>
        canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Employees',
          ownerId: e.id,
          assignedToId: e.id,
          reportingHierarchy,
          employees,
        })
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

    // 1. Security Audit Logs
    for (const log of auditLogs) {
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
        tone: 'purple',
      });
    }

    // 2. Entity Histories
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
        tone: 'indigo',
      });
    }

    // 3. Tasks & Permanent lastReminderSentAt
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
        tone: 'sky',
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
          tone: 'amber',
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
          tone: 'emerald',
        });
      }
    }

    // 4. Customer Interactions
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
        tone: 'emerald',
      });
    }

    // 5. Active Alert State (180-day TTL window)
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
            tone: notif.isCritical ? 'rose' : 'slate',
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
  ]);

  const handleExportCsv = () => {
    if (!canExportAudit) return;

    const headers = [
      'Timestamp',
      'Actor Name',
      'Actor ID',
      'Action',
      'Category',
      'Target Collection',
      'Target Record ID',
      'Previous Value',
      'New Value',
    ];

    const rows = filteredLogs.map((log) => {
      const actor = employeeMap.get(log.actorId);
      const category = getAuditActionCategory(log.action);
      return [
        formatDateTime(log.createdAt, workspace.timeZone),
        actor?.fullName ?? log.actorId,
        log.actorId,
        log.action,
        category,
        log.targetCollection,
        log.targetId,
        log.previousValue ?? '',
        log.newValue ?? '',
      ]
        .map((cell) => escapeCsvCell(String(cell)))
        .join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `security-audit-logs-${workspace.slug}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Append-only Governance Banner & Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 shrink-0 text-indigo-600" />
          <span>
            <span className="font-semibold text-slate-800">
              Append-Only Security Ledger &amp; Audit Explorer (Rev. 4 §3.10.7):
            </span>{' '}
            Immutable logs &amp; live entity timelines without duplicating
            records.
          </span>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('ledger')}
            className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
              viewMode === 'ledger'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Security Audit Ledger
          </button>
          <button
            type="button"
            onClick={() => setViewMode('explorer')}
            className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
              viewMode === 'explorer'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Entity Activity Explorer
          </button>
        </div>
      </div>

      {viewMode === 'explorer' ? (
        <div className="space-y-4">
          {/* Explorer Controls */}
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Entity Type
              </label>
              <select
                aria-label="Audit Explorer Entity Type"
                value={entityType}
                onChange={(e) => {
                  setEntityType(e.target.value as ExplorerEntityType);
                  setSelectedRecordId('');
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                <option value="Lead">Lead</option>
                <option value="Employee">Employee</option>
                <option value="Company">Company</option>
                <option value="Deal">Deal</option>
              </select>
            </div>

            {canUseExplorer && (
              <div className="min-w-[260px] flex-1">
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Scoped {entityType} Record
                </label>
                <select
                  aria-label="Select Entity Record"
                  value={effectiveRecordId}
                  onChange={(e) => setSelectedRecordId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  {explorerRecords.length === 0 ? (
                    <option value="">No accessible records</option>
                  ) : (
                    explorerRecords.map((rec) => (
                      <option key={rec.id} value={rec.id}>
                        {rec.label}
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}
          </div>

          {!canUseExplorer ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center text-xs text-rose-800">
              <ShieldAlert className="mx-auto mb-2 h-8 w-8 text-rose-600" />
              <p className="text-sm font-semibold text-slate-900">
                Dual Authorization Required (Rev. 4 §3.10.7)
              </p>
              <p className="mt-1">
                Accessing the Entity Activity Explorer for{' '}
                <strong>{entityType}</strong> requires both{' '}
                <strong>View Security Audit Logs</strong> authority and{' '}
                <strong>{explorerModule}: View</strong> permission.
              </p>
            </div>
          ) : explorerTimeline.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500 shadow-sm">
              No unified activity events recorded for this {entityType}.
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Activity className="h-4 w-4 text-indigo-600" />
                  Unified Chronological Timeline ({explorerTimeline.length}{' '}
                  events)
                </h3>
                <span className="text-xs text-slate-500">
                  Rendered in {workspace.timeZone}
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {explorerTimeline.map((evt) => (
                  <div
                    key={evt.id}
                    className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={evt.source} tone={evt.tone} />
                        <span className="text-xs font-semibold text-slate-900">
                          {evt.title}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">{evt.details}</p>
                      <p className="text-[11px] text-slate-400">
                        Actor: {evt.actorName}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-500">
                      {formatDateTime(evt.timestamp, workspace.timeZone)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Filter & Export Toolbar */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-medium text-slate-600">
                Showing {filteredLogs.length} of {auditLogs.length} entries
              </span>

              {canExportAudit && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={filteredLogs.length === 0}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Download className="h-4 w-4 text-indigo-600" />
                  Export Audit CSV
                </button>
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="relative sm:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by actor, action, collection, record ID, or change details..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <select
                  aria-label="Filter by Action Category"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value as AuditActionCategory);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  {ACTION_CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Audit Logs Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {paginatedLogs.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <FileText className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-medium text-slate-900">
                  No matching audit logs
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Adjust your search query or action category.
                </p>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="whitespace-nowrap px-4 py-3">
                          Timestamp
                        </th>
                        <th className="whitespace-nowrap px-4 py-3">Actor</th>
                        <th className="whitespace-nowrap px-4 py-3">Action</th>
                        <th className="whitespace-nowrap px-4 py-3">
                          Target Collection &amp; Record ID
                        </th>
                        <th className="px-4 py-3">Summary Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {paginatedLogs.map((log) => {
                        const actor = employeeMap.get(log.actorId);
                        const category = getAuditActionCategory(log.action);
                        const tone = getActionTone(category);

                        return (
                          <tr
                            key={log.id}
                            className="transition-colors hover:bg-slate-50/70"
                          >
                            <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                              {formatDateTime(log.createdAt, workspace.timeZone)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5">
                              <div className="flex items-center gap-2">
                                <Shield className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                <div>
                                  <div className="text-xs font-semibold text-slate-900">
                                    {actor?.fullName ?? log.actorId}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {actor?.email ?? log.actorId}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5">
                              <div className="flex flex-col items-start gap-1">
                                <StatusBadge status={log.action} tone={tone} />
                                <span className="text-[11px] text-slate-400">
                                  {category}
                                </span>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5 text-xs">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-700">
                                {log.targetCollection}
                              </span>
                              <span className="mx-1 text-slate-400">/</span>
                              <span className="font-mono text-slate-600">
                                {log.targetId}
                              </span>
                            </td>
                            <td className="max-w-md px-4 py-3.5 text-xs leading-relaxed text-slate-700">
                              {formatSummaryDetails(log)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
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
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
