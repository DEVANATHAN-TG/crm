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
  '#f43f5e',
  '#f59e0b',
  '#6366f1',
  '#0ea5e9',
  '#8b5cf6',
  '#10b981',
  '#64748b',
];

const TASK_STATUS_COLORS: Record<string, string> = {
  Overdue: '#f43f5e',
  Pending: '#f59e0b',
  'In Progress': '#0ea5e9',
  Completed: '#10b981',
  Cancelled: '#94a3b8',
};

const CHANNEL_COLORS: Record<string, string> = {
  Call: '#4f46e5',
  Email: '#0ea5e9',
  Meeting: '#10b981',
  WhatsApp: '#22c55e',
  Note: '#8b5cf6',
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
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Lost Deal Reasons
              </h2>
              <p className="text-xs text-slate-500">
                Share of lost deal value ({currencyCode}) by reason
              </p>
            </div>
            <div className="text-right">
              <div className="text-xs font-semibold text-rose-600">
                {formatCurrency(lostTotals.lostValue, currencyCode)}
              </div>
              <div className="text-[11px] text-slate-500">
                {lostTotals.count} lost{' '}
                {lostTotals.count === 1 ? 'deal' : 'deals'}
              </div>
            </div>
          </div>

          <div className="h-72 w-full min-w-0">
            {!isClient ? (
              <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />
            ) : lostReasons.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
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
                      borderRadius: '0.5rem',
                      borderColor: '#e2e8f0',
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
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-7">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Lost Deal Reasons Breakdown
            </h2>
            <p className="text-xs text-slate-500">
              Deal count and revenue impact by recorded lost reason
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Lost Reason</th>
                  <th className="px-4 py-3 text-right">Deals Lost</th>
                  <th className="px-4 py-3 text-right">Value Share</th>
                  <th className="px-4 py-3 text-right">
                    Lost Value ({currencyCode})
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {lostReasons.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-xs text-slate-500"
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
                        className="transition-colors hover:bg-slate-50"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 font-medium text-slate-900">
                            <span
                              className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: color }}
                            />
                            <span>{row.reason}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-slate-700">
                          {row.count}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-600">
                          {sharePct.toFixed(1)}%
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-rose-600">
                          {formatCurrency(row.lostValue, currencyCode)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {lostReasons.length > 0 && (
                <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                  <tr>
                    <td className="px-4 py-3">Total Lost</td>
                    <td className="px-4 py-3 text-right">{lostTotals.count}</td>
                    <td className="px-4 py-3 text-right">100.0%</td>
                    <td className="px-4 py-3 text-right text-rose-600">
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
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Interactions by Channel
              </h2>
              <p className="text-xs text-slate-500">
                Customer touchpoints logged across outreach channels
              </p>
            </div>
            <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
              {totalInteractions} logged
            </span>
          </div>

          <div className="h-56 w-full min-w-0">
            {!isClient ? (
              <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />
            ) : totalInteractions === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                No interactions logged for the current filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={hygiene.channels}
                  margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="channel"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <Tooltip
                    formatter={(value) => [Number(value ?? 0), 'Interactions']}
                    contentStyle={{
                      borderRadius: '0.5rem',
                      borderColor: '#e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {hygiene.channels.map((entry) => (
                      <Cell
                        key={entry.channel}
                        fill={CHANNEL_COLORS[entry.channel] ?? '#4f46e5'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="mt-4 grid grid-cols-5 gap-2 border-t border-slate-100 pt-3">
            {hygiene.channels.map((item) => (
              <div
                key={item.channel}
                className="rounded-lg bg-slate-50 px-2 py-2 text-center"
              >
                <div className="text-[11px] font-medium text-slate-500">
                  {item.channel}
                </div>
                <div className="mt-0.5 text-sm font-semibold text-slate-900">
                  {item.count}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Task Status Distribution */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Task Execution & Hygiene
              </h2>
              <p className="text-xs text-slate-500">
                Task status distribution: Completed, Pending / In Progress,
                Overdue
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              {taskSummary.total} tasks
            </span>
          </div>

          <div className="mb-4 grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2.5">
              <div className="text-[11px] font-medium text-emerald-700">
                Completed
              </div>
              <div className="mt-0.5 text-lg font-bold text-emerald-900">
                {taskSummary.completed}
              </div>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2.5">
              <div className="text-[11px] font-medium text-amber-700">
                Pending / In Progress
              </div>
              <div className="mt-0.5 text-lg font-bold text-amber-900">
                {taskSummary.pendingInProgress}
              </div>
            </div>
            <div className="rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2.5">
              <div className="text-[11px] font-medium text-rose-700">
                Overdue
              </div>
              <div className="mt-0.5 text-lg font-bold text-rose-900">
                {taskSummary.overdue}
              </div>
            </div>
          </div>

          <div className="h-52 w-full min-w-0">
            {!isClient ? (
              <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />
            ) : taskSummary.total === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                No tasks match the current filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={hygiene.taskHealth}
                  margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="status"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <Tooltip
                    formatter={(value) => [Number(value ?? 0), 'Tasks']}
                    contentStyle={{
                      borderRadius: '0.5rem',
                      borderColor: '#e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {hygiene.taskHealth.map((entry) => (
                      <Cell
                        key={entry.status}
                        fill={TASK_STATUS_COLORS[entry.status] ?? '#64748b'}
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
