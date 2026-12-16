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
    bar: 'bg-[var(--status-new)]',
    badge: 'bg-[var(--status-new)]/10 text-[var(--status-new)]',
  },
  Contacted: {
    bar: 'bg-[var(--status-new)]',
    badge: 'bg-[var(--status-new)]/12 text-[var(--status-new)]',
  },
  Qualified: {
    bar: 'bg-[var(--accent)]',
    badge: 'bg-[var(--accent-tint)] text-[var(--accent)]',
  },
  Converted: {
    bar: 'bg-[var(--status-won)]',
    badge: 'bg-[var(--status-won)]/12 text-[var(--status-won)]',
  },
  Lost: {
    bar: 'bg-[var(--status-lost)]',
    badge: 'bg-[var(--status-lost)]/12 text-[var(--status-lost)]',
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
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-5">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Lead Progression Funnel
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Stage counts, share of total, and progression across {totalLeadsInFunnel}{' '}
                {totalLeadsInFunnel === 1 ? 'lead' : 'leads'}
              </p>
            </div>
          </div>

          {totalLeadsInFunnel === 0 ? (
            <div className="flex h-72 items-center justify-center text-xs text-[var(--text-muted)]">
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
                          className={`inline-flex items-center rounded-[var(--radius-sm)] px-2 py-0.5 font-medium ${styles.badge}`}
                        >
                          {point.stage}
                        </span>
                        {stepRatio !== null && (
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {stepRatio}% of {prevPoint?.stage}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                        <span>{point.count}</span>
                        <span className="text-[var(--text-muted)]">
                          ({point.pctOfTotal}%)
                        </span>
                      </div>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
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
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-7">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Lead Source Volume &amp; Conversion
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Total, qualified, and converted leads by acquisition channel
            </p>
          </div>

          <div className="h-72 w-full min-w-0">
            {!isClient ? (
              <div className="h-full w-full animate-pulse rounded-[var(--radius-md)] bg-[var(--surface-subtle)]" />
            ) : leadSources.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                No lead source data for the current filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={leadSources}
                  margin={{ top: 8, right: 12, left: 0, bottom: 16 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis
                    dataKey="source"
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    interval={0}
                    angle={-12}
                    textAnchor="end"
                    height={48}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--surface)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-md)',
                      boxShadow: 'var(--shadow-popover)',
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="totalLeads"
                    name="Total Leads"
                    fill="var(--chart-1)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="qualifiedCount"
                    name="Qualified"
                    fill="var(--chart-2)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="convertedCount"
                    name="Converted"
                    fill="var(--chart-5)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Lead Source Attribution Table */}
      <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
        <div className="border-b border-[var(--border)] px-5 py-3.5">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Lead Source Attribution
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[var(--border)] text-sm">
            <thead className="bg-[var(--surface-subtle)] text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="px-5 py-3 text-left">Lead Source</th>
                <th className="px-5 py-3 text-right">Total Leads</th>
                <th className="px-5 py-3 text-right">Qualified</th>
                <th className="px-5 py-3 text-right">Converted</th>
                <th className="px-5 py-3 text-right">Conversion %</th>
                <th className="px-5 py-3 text-right">Won Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] bg-[var(--surface)]">
              {leadSources.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-xs text-[var(--text-muted)]"
                  >
                    No lead sources match the current filters.
                  </td>
                </tr>
              ) : (
                leadSources.map((row) => (
                  <tr key={row.source} className="hover:bg-[var(--surface-subtle)]">
                    <td className="px-5 py-3 font-medium text-[var(--text-primary)]">
                      {row.source}
                    </td>
                    <td className="px-5 py-3 text-right text-[var(--text-secondary)]">
                      {row.totalLeads}
                    </td>
                    <td className="px-5 py-3 text-right text-[var(--text-secondary)]">
                      {row.qualifiedCount}
                    </td>
                    <td className="px-5 py-3 text-right font-medium text-[var(--status-won)]">
                      {row.convertedCount}
                    </td>
                    <td className="px-5 py-3 text-right text-[var(--text-secondary)]">
                      {row.conversionPct}%
                    </td>
                    <td className="px-5 py-3 text-right font-medium text-[var(--text-primary)]">
                      {formatCurrency(row.wonRevenue, currencyCode)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {leadSources.length > 0 && (
              <tfoot className="border-t border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--text-primary)]">
                <tr>
                  <td className="px-5 py-3">Total</td>
                  <td className="px-5 py-3 text-right">{totalSourceLeads}</td>
                  <td className="px-5 py-3 text-right">{totalQualified}</td>
                  <td className="px-5 py-3 text-right text-[var(--status-won)]">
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
