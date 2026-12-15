'use client';

import React, { useSyncExternalStore } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrency } from '@/lib/formatters';
import {
  LeadFunnelPoint,
  LeadFunnelStage,
  LeadSourcePoint,
} from './reportHelpers';

export interface LeadFunnelTabProps {
  leadFunnel: LeadFunnelPoint[];
  leadSources: LeadSourcePoint[];
  currencyCode: string;
}

const emptySubscribe = () => () => {};

const FUNNEL_STAGE_COLORS: Record<
  LeadFunnelStage,
  { bar: string; badge: string }
> = {
  New: {
    bar: 'bg-indigo-500',
    badge: 'bg-indigo-50 text-indigo-700',
  },
  Contacted: {
    bar: 'bg-sky-500',
    badge: 'bg-sky-50 text-sky-700',
  },
  Qualified: {
    bar: 'bg-violet-500',
    badge: 'bg-violet-50 text-violet-700',
  },
  Converted: {
    bar: 'bg-emerald-500',
    badge: 'bg-emerald-50 text-emerald-700',
  },
  Lost: {
    bar: 'bg-rose-400',
    badge: 'bg-rose-50 text-rose-700',
  },
};

export function LeadFunnelTab({
  leadFunnel,
  leadSources,
  currencyCode,
}: LeadFunnelTabProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const totalLeadsInFunnel = leadFunnel.reduce((sum, f) => sum + f.count, 0);
  const maxStageCount = Math.max(1, ...leadFunnel.map((f) => f.count));

  const totalSourceLeads = leadSources.reduce(
    (sum, s) => sum + s.totalLeads,
    0
  );
  const totalQualified = leadSources.reduce(
    (sum, s) => sum + s.qualifiedCount,
    0
  );
  const totalConverted = leadSources.reduce(
    (sum, s) => sum + s.convertedCount,
    0
  );
  const overallConversionPct =
    totalSourceLeads > 0
      ? Math.round((totalConverted / totalSourceLeads) * 1000) / 10
      : 0;
  const totalWonRevenue = leadSources.reduce(
    (sum, s) => sum + s.wonRevenue,
    0
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Lead Progression Funnel */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Lead Progression Funnel
              </h2>
              <p className="text-xs text-slate-500">
                Stage counts, share of total, and progression across {totalLeadsInFunnel}{' '}
                {totalLeadsInFunnel === 1 ? 'lead' : 'leads'}
              </p>
            </div>
          </div>

          {totalLeadsInFunnel === 0 ? (
            <div className="flex h-72 items-center justify-center text-xs text-slate-500">
              No lead data for the current filters.
            </div>
          ) : (
            <div className="space-y-4">
              {leadFunnel.map((point, index) => {
                const styles = FUNNEL_STAGE_COLORS[point.stage];
                const barWidthPct =
                  point.count > 0
                    ? Math.max(6, Math.round((point.count / maxStageCount) * 100))
                    : 0;
                const prevPoint = index > 0 ? leadFunnel[index - 1] : null;
                const stepRatio =
                  prevPoint && prevPoint.count > 0 && point.stage !== 'Lost'
                    ? Math.round((point.count / prevPoint.count) * 1000) / 10
                    : null;

                return (
                  <div key={point.stage} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 font-medium ${styles.badge}`}
                        >
                          {point.stage}
                        </span>
                        {stepRatio !== null && (
                          <span className="text-[11px] text-slate-400">
                            {stepRatio}% of {prevPoint?.stage}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 font-medium text-slate-800">
                        <span>{point.count}</span>
                        <span className="text-slate-400">
                          ({point.pctOfTotal}%)
                        </span>
                      </div>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${styles.bar}`}
                        style={{ width: `${barWidthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Lead Source Attribution BarChart */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Lead Source Volume &amp; Conversion
            </h2>
            <p className="text-xs text-slate-500">
              Total, qualified, and converted leads by acquisition channel
            </p>
          </div>

          <div className="h-72 w-full min-w-0">
            {!isClient ? (
              <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />
            ) : leadSources.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                No lead source data for the current filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={leadSources}
                  margin={{ top: 8, right: 12, left: 0, bottom: 16 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="source"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    interval={0}
                    angle={-12}
                    textAnchor="end"
                    height={48}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '0.5rem',
                      borderColor: '#e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="totalLeads"
                    name="Total Leads"
                    fill="#6366f1"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="qualifiedCount"
                    name="Qualified"
                    fill="#0ea5e9"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="convertedCount"
                    name="Converted"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Lead Source Attribution Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">
            Lead Source Attribution
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3 text-left">Lead Source</th>
                <th className="px-5 py-3 text-right">Total Leads</th>
                <th className="px-5 py-3 text-right">Qualified</th>
                <th className="px-5 py-3 text-right">Converted</th>
                <th className="px-5 py-3 text-right">Conversion %</th>
                <th className="px-5 py-3 text-right">Won Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {leadSources.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-xs text-slate-500"
                  >
                    No lead sources match the current filters.
                  </td>
                </tr>
              ) : (
                leadSources.map((row) => (
                  <tr key={row.source} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {row.source}
                    </td>
                    <td className="px-5 py-3 text-right text-slate-700">
                      {row.totalLeads}
                    </td>
                    <td className="px-5 py-3 text-right text-slate-700">
                      {row.qualifiedCount}
                    </td>
                    <td className="px-5 py-3 text-right font-medium text-emerald-700">
                      {row.convertedCount}
                    </td>
                    <td className="px-5 py-3 text-right text-slate-700">
                      {row.conversionPct}%
                    </td>
                    <td className="px-5 py-3 text-right font-medium text-slate-900">
                      {formatCurrency(row.wonRevenue, currencyCode)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {leadSources.length > 0 && (
              <tfoot className="border-t border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800">
                <tr>
                  <td className="px-5 py-3">Total</td>
                  <td className="px-5 py-3 text-right">{totalSourceLeads}</td>
                  <td className="px-5 py-3 text-right">{totalQualified}</td>
                  <td className="px-5 py-3 text-right text-emerald-700">
                    {totalConverted}
                  </td>
                  <td className="px-5 py-3 text-right">
                    {overallConversionPct}%
                  </td>
                  <td className="px-5 py-3 text-right">
                    {formatCurrency(totalWonRevenue, currencyCode)}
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
