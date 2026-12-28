'use client';

import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { capaApi, CapaAnalyticsResponse } from '@/lib/api/capa';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import { Button } from '@/components/ui';
import { EmptyState } from '@/components/shared/EmptyState';
import { categoryLabel } from './capaHelpers';

export interface ReportsCapaTabProps {
  dateFrom: string;
  dateTo: string;
  isClient: boolean;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function ReportsCapaTab({
  dateFrom,
  dateTo,
  isClient,
}: ReportsCapaTabProps) {
  const permissions = useAppSelector(selectCurrentPermissions);
  const canExport = hasAction(permissions, 'Capa', 'Export');
  const [data, setData] = useState<CapaAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    capaApi
      .getAnalytics({ dateFrom, dateTo }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setData(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : 'Failed to load CAPA analytics.'
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [dateFrom, dateTo]);

  const handleExportCsv = () => {
    if (!data) return;
    const headers = [
      'CAPA Number',
      'Title',
      'Service Type',
      'Category',
      'Status',
      'Issue Count',
      'Affected Clients',
      'Recurrence Count',
    ];
    const rows = data.topRecurringProblems.map((r) =>
      [
        r.capaNumber,
        r.title,
        r.serviceType,
        categoryLabel(r.category),
        r.status,
        r.issueCount,
        r.affectedCompanies,
        r.recurrenceCount,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `capa-analytics-${dateFrom}-to-${dateTo}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-xl bg-[var(--surface-subtle)]" />
        <div className="h-64 animate-pulse rounded-xl bg-[var(--surface-subtle)]" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 p-4 text-xs text-[var(--status-lost)]">
        {error}
      </div>
    );
  }

  if (!data) {
    return (
      <EmptyState
        title="No CAPA analytics"
        description="Log client service issues and CAPAs to populate analytics."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[var(--text-secondary)]">
          Showing metrics from <strong>{data.meta.dateFrom}</strong> to{' '}
          <strong>{data.meta.dateTo}</strong> ({data.meta.timeZone})
        </p>
        {canExport && (
          <Button
            size="sm"
            variant="secondary"
            icon={<Download className="h-3.5 w-3.5" />}
            onClick={handleExportCsv}
          >
            Export CSV
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-[11px] text-[var(--text-muted)]">Open Issues</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {data.openIssues}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-[11px] text-[var(--text-muted)]">Open CAPAs</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {data.openCapas}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-[11px] text-[var(--text-muted)]">Overdue Actions</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-red-600">
            {data.overdueActions}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-[11px] text-[var(--text-muted)]">
            Avg Resolution (hrs)
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {data.avgResolutionHours}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-[11px] text-[var(--text-muted)]">Recurrence Rate</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {data.recurrenceRatePct}%
          </p>
        </div>
      </div>

      {data.changeRequestSummary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <p className="text-[11px] text-[var(--text-muted)]">
              Open Change Requests
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums">
              {data.changeRequestSummary.openCount}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <p className="text-[11px] text-[var(--text-muted)]">
              Avg CR Completion (hrs)
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums">
              {data.changeRequestSummary.avgCompletionHours}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <p className="text-[11px] text-[var(--text-muted)]">
              Billable Change Requests
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums">
              {data.changeRequestSummary.billableCount}
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h3 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Issues by Service Type
          </h3>
          {isClient && data.issuesByServiceType.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.issuesByServiceType}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="serviceType" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-[var(--text-muted)]">
              No service type issue data in this range.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h3 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Issues by Category
          </h3>
          {isClient && data.issuesByCategory.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.issuesByCategory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-[var(--text-muted)]">
              No category issue data in this range.
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h3 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Clients Affected by Category
          </h3>
          {data.clientsAffectedByCategory.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">
              No affected client data in this range.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {data.clientsAffectedByCategory.map((row) => (
                <div
                  key={row.category}
                  className="flex items-center justify-between py-2 text-xs"
                >
                  <span className="text-[var(--text-primary)]">
                    {categoryLabel(row.category)}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {row.clientCount} client(s)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h3 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Monthly Issue Trend
          </h3>
          {isClient && data.monthlyTrend.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0d9488" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-[var(--text-muted)]">
              No trend data in this range.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
