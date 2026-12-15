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
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-6">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Monthly Won vs. Open Pipeline
            </h2>
            <p className="text-xs text-slate-500">
              Closed-won revenue vs. active open pipeline by month ({currencyCode})
            </p>
          </div>

          <div className="h-80 w-full min-w-0">
            {!isClient ? (
              <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />
            ) : revenueTrend.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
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
                      <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.03} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748b' }}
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
                      borderRadius: '0.5rem',
                      borderColor: '#e2e8f0',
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
                    stroke="#4f46e5"
                    strokeWidth={2}
                    fill="url(#reportOpenPipelineFill)"
                  />
                  <Bar
                    dataKey="wonValue"
                    name="wonValue"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                    barSize={24}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Pipeline Stage Conversion & Value Breakdown (Horizontal BarChart) */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-6">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Pipeline Stage Value &amp; Weighted Forecast
            </h2>
            <p className="text-xs text-slate-500">
              Total vs. probability-weighted value across stages ({currencyCode})
            </p>
          </div>

          <div className="h-80 w-full min-w-0">
            {!isClient ? (
              <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />
            ) : stageBreakdown.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                No pipeline stage data for the current filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stageBreakdown}
                  layout="vertical"
                  margin={{ top: 8, right: 16, left: 8, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(v: number) =>
                      formatCurrency(v, currencyCode, true)
                    }
                  />
                  <YAxis
                    type="category"
                    dataKey="stageName"
                    width={120}
                    tick={{ fontSize: 11, fill: '#475569' }}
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
                      borderRadius: '0.5rem',
                      borderColor: '#e2e8f0',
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
                    fill="#4f46e5"
                    radius={[0, 4, 4, 0]}
                    barSize={12}
                  />
                  <Bar
                    dataKey="weightedValue"
                    name="weightedValue"
                    fill="#0ea5e9"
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
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">
            Stage Conversion &amp; Value Breakdown
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3 text-left">Pipeline Stage</th>
                <th className="px-5 py-3 text-right">Deals</th>
                <th className="px-5 py-3 text-right">Total Value</th>
                <th className="px-5 py-3 text-right">Weighted Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {stageBreakdown.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-5 py-8 text-center text-xs text-slate-500"
                  >
                    No pipeline stages match the current filters.
                  </td>
                </tr>
              ) : (
                stageBreakdown.map((row) => (
                  <tr key={row.stageName} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {row.stageName}
                    </td>
                    <td className="px-5 py-3 text-right text-slate-700">
                      {row.dealCount}
                    </td>
                    <td className="px-5 py-3 text-right font-medium text-slate-900">
                      {formatCurrency(row.totalValue, currencyCode)}
                    </td>
                    <td className="px-5 py-3 text-right text-indigo-700">
                      {formatCurrency(row.weightedValue, currencyCode)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {stageBreakdown.length > 0 && (
              <tfoot className="border-t border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800">
                <tr>
                  <td className="px-5 py-3">Total</td>
                  <td className="px-5 py-3 text-right">{totalDeals}</td>
                  <td className="px-5 py-3 text-right">
                    {formatCurrency(totalStageValue, currencyCode)}
                  </td>
                  <td className="px-5 py-3 text-right text-indigo-700">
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
