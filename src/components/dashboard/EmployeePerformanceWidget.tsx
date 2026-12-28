'use client';

import React, { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowRight, Users } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardEmployeePerformanceItem } from '@/lib/api/dashboard';
import { formatCurrency } from '@/lib/formatters';
import { EmptyState } from '@/components/shared/EmptyState';

interface EmployeePerformanceWidgetProps {
  items: DashboardEmployeePerformanceItem[];
  currencyCode: string;
}

const emptySubscribe = () => () => {};

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-md)',
  boxShadow: 'var(--shadow-popover)',
  color: 'var(--text-primary)',
  fontSize: '12px',
};

export function EmployeePerformanceWidget({
  items,
  currencyCode,
}: EmployeePerformanceWidgetProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Employee Performance
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Top {Math.max(items.length, 1)} employees in scope by won revenue
          </p>
        </div>
        <Link
          href="/reports?tab=employee-performance"
          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
        >
          View full report
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No employee performance data"
          description="No employee metrics match the selected scope and date range."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
          <div className="h-[220px] w-full min-w-0 lg:col-span-2">
            {!isClient ? (
              <div className="h-full w-full animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-subtle)]" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={items}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                    tickFormatter={(v) => formatCurrency(Number(v ?? 0), currencyCode)}
                  />
                  <YAxis
                    type="category"
                    dataKey="fullName"
                    width={110}
                    tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val) => [
                      formatCurrency(Number(val ?? 0), currencyCode),
                      'Won Revenue',
                    ]}
                  />
                  <Bar
                    dataKey="wonRevenue"
                    fill="var(--status-won)"
                    radius={[0, 4, 4, 0]}
                    barSize={18}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="overflow-x-auto lg:col-span-3">
            <table className="min-w-full divide-y divide-[var(--border)] text-left text-xs">
              <thead className="bg-[var(--surface-subtle)]">
                <tr>
                  <th className="px-3 py-2 font-semibold text-[var(--text-primary)]">
                    Employee
                  </th>
                  <th className="px-3 py-2 text-right font-semibold text-[var(--text-primary)]">
                    Leads
                  </th>
                  <th className="px-3 py-2 text-right font-semibold text-[var(--text-primary)]">
                    Won
                  </th>
                  <th className="px-3 py-2 text-right font-semibold text-[var(--text-primary)]">
                    Won Revenue
                  </th>
                  <th className="px-3 py-2 text-right font-semibold text-[var(--text-primary)]">
                    Open Tasks
                  </th>
                  <th className="px-3 py-2 text-right font-semibold text-[var(--text-primary)]">
                    Overdue
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {items.map((row) => (
                  <tr
                    key={row.employeeId}
                    className="hover:bg-[var(--surface-subtle)]/60"
                  >
                    <td className="px-3 py-2 font-medium text-[var(--text-primary)]">
                      {row.fullName}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-[var(--text-secondary)]">
                      {row.leadsAssigned}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-[var(--text-secondary)]">
                      {row.dealsWon}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums text-[var(--status-won)]">
                      {formatCurrency(row.wonRevenue, currencyCode)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-[var(--text-secondary)]">
                      {row.openTasks}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-[var(--status-lost)]">
                      {row.overdueTasks}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
