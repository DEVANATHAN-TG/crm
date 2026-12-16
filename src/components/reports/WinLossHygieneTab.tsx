'use client';

import React, { useMemo, useSyncExternalStore } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrency } from '@/lib/formatters';
import { HygieneData, LostReasonPoint } from './reportHelpers';

export interface WinLossHygieneTabProps {
  lostReasons: LostReasonPoint[];
  hygiene: HygieneData;
  currencyCode: string;
}

const emptySubscribe = () => () => {};

const LOST_PIE_COLORS = [
  'var(--status-lost)',
  'var(--chart-3)',
  'var(--chart-2)',
  'var(--chart-4)',
  'var(--chart-1)',
  'var(--chart-5)',
  'var(--chart-6)',
];

const TASK_STATUS_COLORS: Record<string, string> = {
  Overdue: 'var(--status-lost)',
  Pending: 'var(--status-proposal)',
  'In Progress': 'var(--status-new)',
  Completed: 'var(--status-won)',
  Cancelled: 'var(--chart-6)',
};

const CHANNEL_COLORS: Record<string, string> = {
  Call: 'var(--chart-2)',
  Email: 'var(--chart-1)',
  Meeting: 'var(--chart-5)',
  WhatsApp: 'var(--status-won)',
  Note: 'var(--chart-3)',
};

export function WinLossHygieneTab({
  lostReasons,
  hygiene,
  currencyCode,
}: WinLossHygieneTabProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const lostTotals = useMemo(
    () =>
      lostReasons.reduce(
        (acc, row) => ({
          count: acc.count + row.count,
          lostValue: acc.lostValue + row.lostValue,
        }),
        { count: 0, lostValue: 0 }
      ),
    [lostReasons]
  );

  const totalInteractions = useMemo(
    () => hygiene.channels.reduce((sum, item) => sum + item.count, 0),
    [hygiene.channels]
  );

  const taskSummary = useMemo(() => {
    const byStatus = new Map(
      hygiene.taskHealth.map((item) => [item.status, item.count])
    );
    const completed = byStatus.get('Completed') ?? 0;
    const pendingInProgress =
      (byStatus.get('Pending') ?? 0) + (byStatus.get('In Progress') ?? 0);
    const overdue = byStatus.get('Overdue') ?? 0;
    const cancelled = byStatus.get('Cancelled') ?? 0;
    const total = completed + pendingInProgress + overdue + cancelled;

    return {
      completed,
      pendingInProgress,
      overdue,
      cancelled,
      total,
    };
  }, [hygiene.taskHealth]);

  return (
    <div className="space-y-6">
      {/* Lost Deal Reasons Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Donut Chart */}
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-5">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Lost Deal Reasons
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Share of lost deal value ({currencyCode}) by reason
              </p>
            </div>
            <div className="text-right">
              <div className="text-xs font-semibold text-[var(--status-lost)]">
                {formatCurrency(lostTotals.lostValue, currencyCode)}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {lostTotals.count} lost{' '}
                {lostTotals.count === 1 ? 'deal' : 'deals'}
              </div>
            </div>
          </div>

          <div className="h-72 w-full min-w-0">
            {!isClient ? (
              <div className="h-full w-full animate-pulse rounded-[var(--radius-md)] bg-[var(--surface-subtle)]" />
            ) : lostReasons.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                No lost deals match the current filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={lostReasons}
                    dataKey="lostValue"
                    nameKey="reason"
                    cx="50%"
                    cy="48%"
                    innerRadius={56}
                    outerRadius={86}
                    paddingAngle={3}
                  >
                    {lostReasons.map((entry, idx) => (
                      <Cell
                        key={entry.reason}
                        fill={LOST_PIE_COLORS[idx % LOST_PIE_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value, name) => [
                      formatCurrency(Number(value ?? 0), currencyCode),
                      String(name),
                    ]}
                    contentStyle={{
                      backgroundColor: 'var(--surface)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-md)',
                      boxShadow: 'var(--shadow-popover)',
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Lost Reasons Table */}
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] lg:col-span-7">
          <div className="border-b border-[var(--border)] px-5 py-4">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Lost Deal Reasons Breakdown
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Deal count and revenue impact by recorded lost reason
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[var(--border)] text-left text-xs">
              <thead className="bg-[var(--surface-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3">Lost Reason</th>
                  <th className="px-4 py-3 text-right">Deals Lost</th>
                  <th className="px-4 py-3 text-right">Value Share</th>
                  <th className="px-4 py-3 text-right">
                    Lost Value ({currencyCode})
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] bg-[var(--surface)]">
                {lostReasons.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-xs text-[var(--text-muted)]"
                    >
                      No lost deals recorded for the current filters.
                    </td>
                  </tr>
                ) : (
                  lostReasons.map((row, idx) => {
                    const sharePct =
                      lostTotals.lostValue > 0
                        ? Math.round(
                            (row.lostValue / lostTotals.lostValue) * 1000
                          ) / 10
                        : 0;
                    const color =
                      LOST_PIE_COLORS[idx % LOST_PIE_COLORS.length];

                    return (
                      <tr
                        key={row.reason}
                        className="transition-colors hover:bg-[var(--surface-subtle)]"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                            <span
                              className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: color }}
                            />
                            <span>{row.reason}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-[var(--text-secondary)]">
                          {row.count}
                        </td>
                        <td className="px-4 py-3 text-right text-[var(--text-secondary)]">
                          {sharePct.toFixed(1)}%
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-[var(--status-lost)]">
                          {formatCurrency(row.lostValue, currencyCode)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {lostReasons.length > 0 && (
                <tfoot className="border-t border-[var(--border)] bg-[var(--surface-subtle)] font-semibold text-[var(--text-primary)]">
                  <tr>
                    <td className="px-4 py-3">Total Lost</td>
                    <td className="px-4 py-3 text-right">{lostTotals.count}</td>
                    <td className="px-4 py-3 text-right">100.0%</td>
                    <td className="px-4 py-3 text-right text-[var(--status-lost)]">
                      {formatCurrency(lostTotals.lostValue, currencyCode)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      </div>

      {/* Activity & Task Execution Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Interactions by Channel */}
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Interactions by Channel
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Customer touchpoints logged across outreach channels
              </p>
            </div>
            <span className="rounded-full bg-[var(--accent-tint)] px-2.5 py-1 text-xs font-semibold text-[var(--accent)]">
              {totalInteractions} logged
            </span>
          </div>

          <div className="h-56 w-full min-w-0">
            {!isClient ? (
              <div className="h-full w-full animate-pulse rounded-lg bg-[var(--surface-subtle)]" />
            ) : totalInteractions === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                No interactions logged for the current filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={hygiene.channels}
                  margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis
                    dataKey="channel"
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                  />
                  <Tooltip
                    formatter={(value) => [Number(value ?? 0), 'Interactions']}
                    contentStyle={{
                      backgroundColor: 'var(--surface)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-md)',
                      boxShadow: 'var(--shadow-popover)',
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {hygiene.channels.map((entry) => (
                      <Cell
                        key={entry.channel}
                        fill={CHANNEL_COLORS[entry.channel] ?? 'var(--chart-1)'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="mt-4 grid grid-cols-5 gap-2 border-t border-[var(--border)] pt-3">
            {hygiene.channels.map((item) => (
              <div
                key={item.channel}
                className="rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] px-2 py-2 text-center"
              >
                <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                  {item.channel}
                </div>
                <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                  {item.count}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Task Status Distribution */}
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Task Execution & Hygiene
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Task status distribution: Completed, Pending / In Progress,
                Overdue
              </p>
            </div>
            <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)]">
              {taskSummary.total} tasks
            </span>
          </div>

          <div className="mb-4 grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-[var(--status-won)]/25 bg-[var(--status-won)]/10 px-3 py-2.5">
              <div className="text-[11px] font-medium text-[var(--status-won)]">
                Completed
              </div>
              <div className="mt-0.5 text-lg font-bold text-[var(--status-won)]">
                {taskSummary.completed}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--status-proposal)]/25 bg-[var(--status-proposal)]/10 px-3 py-2.5">
              <div className="text-[11px] font-medium text-[var(--status-proposal)]">
                Pending / In Progress
              </div>
              <div className="mt-0.5 text-lg font-bold text-[var(--status-proposal)]">
                {taskSummary.pendingInProgress}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--status-lost)]/25 bg-[var(--status-lost)]/10 px-3 py-2.5">
              <div className="text-[11px] font-medium text-[var(--status-lost)]">
                Overdue
              </div>
              <div className="mt-0.5 text-lg font-bold text-[var(--status-lost)]">
                {taskSummary.overdue}
              </div>
            </div>
          </div>

          <div className="h-52 w-full min-w-0">
            {!isClient ? (
              <div className="h-full w-full animate-pulse rounded-[var(--radius-md)] bg-[var(--surface-subtle)]" />
            ) : taskSummary.total === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                No tasks match the current filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={hygiene.taskHealth}
                  margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis
                    dataKey="status"
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                  />
                  <Tooltip
                    formatter={(value) => [Number(value ?? 0), 'Tasks']}
                    contentStyle={{
                      backgroundColor: 'var(--surface)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-md)',
                      boxShadow: 'var(--shadow-popover)',
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {hygiene.taskHealth.map((entry) => (
                      <Cell
                        key={entry.status}
                        fill={TASK_STATUS_COLORS[entry.status] ?? 'var(--chart-6)'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
