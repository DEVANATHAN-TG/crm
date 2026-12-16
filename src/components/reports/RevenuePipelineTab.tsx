'use client';

import React, { useSyncExternalStore } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrency } from '@/lib/formatters';
import { RevenueTrendPoint, StageBreakdownPoint } from './reportHelpers';

export interface RevenuePipelineTabProps {
  revenueTrend: RevenueTrendPoint[];
  stageBreakdown: StageBreakdownPoint[];
  currencyCode: string;
}

const emptySubscribe = () => () => {};

export function RevenuePipelineTab({
  revenueTrend,
  stageBreakdown,
  currencyCode,
}: RevenuePipelineTabProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const totalDeals = stageBreakdown.reduce((sum, s) => sum + s.dealCount, 0);
  const totalStageValue = stageBreakdown.reduce(
    (sum, s) => sum + s.totalValue,
    0
  );
  const totalWeightedValue = stageBreakdown.reduce(
    (sum, s) => sum + s.weightedValue,
    0
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Monthly Won vs Open Pipeline (ComposedChart: Bar + Area) */}
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-6">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Monthly Won vs. Open Pipeline
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Closed-won revenue vs. active open pipeline by month ({currencyCode})
            </p>
          </div>

          <div className="h-80 w-full min-w-0">
            {!isClient ? (
              <div className="h-full w-full animate-pulse rounded-[var(--radius-md)] bg-[var(--surface-subtle)]" />
            ) : revenueTrend.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                No revenue trend data for the current filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={revenueTrend}
                  margin={{ top: 8, right: 12, left: 4, bottom: 8 }}
                >
                  <defs>
                    <linearGradient
                      id="reportOpenPipelineFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0.03} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    tickFormatter={(v: number) =>
                      formatCurrency(v, currencyCode, true)
                    }
                  />
                  <Tooltip
                    formatter={(value, name) => [
                      formatCurrency(Number(value ?? 0), currencyCode),
                      name === 'wonValue' ? 'Won Revenue' : 'Open Pipeline',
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
                  <Legend
                    wrapperStyle={{ fontSize: '12px' }}
                    formatter={(value) =>
                      value === 'wonValue' ? 'Won Revenue' : 'Open Pipeline'
                    }
                  />
                  <Area
                    type="monotone"
                    dataKey="openValue"
                    name="openValue"
                    stroke="var(--chart-1)"
                    strokeWidth={2}
                    fill="url(#reportOpenPipelineFill)"
                  />
                  <Bar
                    dataKey="wonValue"
                    name="wonValue"
                    fill="var(--chart-5)"
                    radius={[4, 4, 0, 0]}
                    barSize={24}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Pipeline Stage Conversion & Value Breakdown (Horizontal BarChart) */}
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-6">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Pipeline Stage Value &amp; Weighted Forecast
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Total vs. probability-weighted value across stages ({currencyCode})
            </p>
          </div>

          <div className="h-80 w-full min-w-0">
            {!isClient ? (
              <div className="h-full w-full animate-pulse rounded-[var(--radius-md)] bg-[var(--surface-subtle)]" />
            ) : stageBreakdown.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                No pipeline stage data for the current filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stageBreakdown}
                  layout="vertical"
                  margin={{ top: 8, right: 16, left: 8, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    tickFormatter={(v: number) =>
                      formatCurrency(v, currencyCode, true)
                    }
                  />
                  <YAxis
                    type="category"
                    dataKey="stageName"
                    width={120}
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                  />
                  <Tooltip
                    formatter={(value, name) => {
                      const num = Number(value ?? 0);
                      if (name === 'totalValue') {
                        return [
                          formatCurrency(num, currencyCode),
                          'Total Value',
                        ];
                      }
                      if (name === 'weightedValue') {
                        return [
                          formatCurrency(num, currencyCode),
                          'Weighted Value',
                        ];
                      }
                      return [num, 'Deals'];
                    }}
                    labelFormatter={(label, payload) => {
                      const count = payload?.[0]?.payload?.dealCount;
                      return count !== undefined
                        ? `${String(label)} (${count} ${count === 1 ? 'deal' : 'deals'})`
                        : String(label);
                    }}
                    contentStyle={{
                      backgroundColor: 'var(--surface)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-md)',
                      boxShadow: 'var(--shadow-popover)',
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: '12px' }}
                    formatter={(value) =>
                      value === 'totalValue' ? 'Total Value' : 'Weighted Value'
                    }
                  />
                  <Bar
                    dataKey="totalValue"
                    name="totalValue"
                    fill="var(--chart-1)"
                    radius={[0, 4, 4, 0]}
                    barSize={12}
                  />
                  <Bar
                    dataKey="weightedValue"
                    name="weightedValue"
                    fill="var(--chart-2)"
                    radius={[0, 4, 4, 0]}
                    barSize={12}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Stage Breakdown Table */}
      <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
        <div className="border-b border-[var(--border)] px-5 py-3.5">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Stage Conversion &amp; Value Breakdown
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[var(--border)] text-sm">
            <thead className="bg-[var(--surface-subtle)] text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="px-5 py-3 text-left">Pipeline Stage</th>
                <th className="px-5 py-3 text-right">Deals</th>
                <th className="px-5 py-3 text-right">Total Value</th>
                <th className="px-5 py-3 text-right">Weighted Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] bg-[var(--surface)]">
              {stageBreakdown.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-5 py-8 text-center text-xs text-[var(--text-muted)]"
                  >
                    No pipeline stages match the current filters.
                  </td>
                </tr>
              ) : (
                stageBreakdown.map((row) => (
                  <tr key={row.stageName} className="hover:bg-[var(--surface-subtle)]">
                    <td className="px-5 py-3 font-medium text-[var(--text-primary)]">
                      {row.stageName}
                    </td>
                    <td className="px-5 py-3 text-right text-[var(--text-secondary)]">
                      {row.dealCount}
                    </td>
                    <td className="px-5 py-3 text-right font-medium text-[var(--text-primary)]">
                      {formatCurrency(row.totalValue, currencyCode)}
                    </td>
                    <td className="px-5 py-3 text-right text-[var(--accent)]">
                      {formatCurrency(row.weightedValue, currencyCode)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {stageBreakdown.length > 0 && (
              <tfoot className="border-t border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--text-primary)]">
                <tr>
                  <td className="px-5 py-3">Total</td>
                  <td className="px-5 py-3 text-right">{totalDeals}</td>
                  <td className="px-5 py-3 text-right">
                    {formatCurrency(totalStageValue, currencyCode)}
                  </td>
                  <td className="px-5 py-3 text-right text-[var(--accent)]">
                    {formatCurrency(totalWeightedValue, currencyCode)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
