'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import {
  Area,
  AreaChart,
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
import { Deal, Lead, Pipeline } from '@/types/crm';
import { formatCurrency } from '@/lib/formatters';

interface DashboardChartsProps {
  currencyCode: string;
  deals: Deal[];
  leads: Lead[];
  pipelines: Pipeline[];
  selectedPipelineId?: string;
  showPipelineStage?: boolean;
  showLeadSource?: boolean;
  showTotalRevenue?: boolean;
}

const PIE_COLORS = [
  '#4f46e5',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#f43f5e',
  '#64748b',
];

const emptySubscribe = () => () => {};

export function DashboardCharts({
  currencyCode,
  deals,
  leads,
  pipelines,
  selectedPipelineId = 'all',
  showPipelineStage = false,
  showLeadSource = true,
  showTotalRevenue = true,
}: DashboardChartsProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [leadGroupBy, setLeadGroupBy] = useState<'source' | 'status'>('source');

  // 1. Pipeline Stage Breakdown (Bar Chart)
  const stageChartData = useMemo(() => {
    const activePipelines = pipelines.filter((p) => !p.isArchived);
    const targetPipelines =
      selectedPipelineId === 'all'
        ? activePipelines
        : activePipelines.filter((p) => p.id === selectedPipelineId);

    const stages = targetPipelines
      .flatMap((p) => p.stages)
      .filter((s) => !s.isArchived)
      .sort((a, b) => a.stageOrder - b.stageOrder);

    return stages.map((stage) => {
      const stageDeals = deals.filter((d) => d.dealStageId === stage.id);
      const totalValue = stageDeals.reduce((sum, d) => sum + d.dealValue, 0);
      return {
        stageName:
          stage.stageName.length > 16
            ? `${stage.stageName.slice(0, 15)}…`
            : stage.stageName,
        fullStageName: stage.stageName,
        dealCount: stageDeals.length,
        totalValue,
      };
    });
  }, [deals, pipelines, selectedPipelineId]);

  // 2. Leads by Source / Status (Donut Chart)
  const leadDonutData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const lead of leads) {
      const key =
        leadGroupBy === 'source' ? lead.leadSource : lead.leadStatus;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, value]) => ({
      name,
      value,
    }));
  }, [leads, leadGroupBy]);

  // 3. Deal Value Trend (Area Chart: Won vs Open vs Loss by Month)
  const trendData = useMemo(() => {
    const buckets = new Map<
      string,
      {
        monthKey: string;
        label: string;
        openValue: number;
        wonValue: number;
        lostValue: number;
      }
    >();

    for (const deal of deals) {
      const d = new Date(deal.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        '0'
      )}`;
      const label = d.toLocaleDateString('en-US', {
        month: 'short',
        year: '2-digit',
      });

      const existing = buckets.get(monthKey) ?? {
        monthKey,
        label,
        openValue: 0,
        wonValue: 0,
        lostValue: 0,
      };

      if (deal.closureStatus === 'Won') {
        existing.wonValue += deal.dealValue;
      } else if (deal.closureStatus === 'Lost') {
        existing.lostValue += deal.dealValue;
      } else if (deal.closureStatus === 'Open') {
        existing.openValue += deal.dealValue;
      }

      buckets.set(monthKey, existing);
    }

    return Array.from(buckets.values()).sort((a, b) =>
      a.monthKey.localeCompare(b.monthKey)
    );
  }, [deals]);

  const totalWonRevenue = useMemo(
    () =>
      deals
        .filter((d) => d.closureStatus === 'Won')
        .reduce((sum, d) => sum + d.dealValue, 0),
    [deals]
  );

  if (!showPipelineStage && !showLeadSource && !showTotalRevenue) {
    return null;
  }

  const leadSourceColClass =
    showPipelineStage || showTotalRevenue ? 'lg:col-span-5' : 'lg:col-span-12';
  const totalRevenueColClass =
    !showPipelineStage && showLeadSource ? 'lg:col-span-7' : 'lg:col-span-12';

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Pipeline Stage Breakdown (Bar Chart) */}
      {showPipelineStage && (
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Pipeline Stage Breakdown
            </h2>
            <p className="text-xs text-slate-500">
              Deal value ({currencyCode}) & count across active stages
            </p>
          </div>
        </div>

        <div className="h-72 w-full min-w-0">
          {!isClient ? (
            <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />
          ) : stageChartData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              No pipeline stage data for the current filters.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stageChartData}
                margin={{ top: 8, right: 12, left: 4, bottom: 16 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="stageName"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  interval={0}
                  angle={-12}
                  textAnchor="end"
                  height={48}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickFormatter={(v: number) =>
                    formatCurrency(v, currencyCode, true)
                  }
                />
                <Tooltip
                  formatter={(value, name) => {
                    const num = Number(value ?? 0);
                    if (name === 'totalValue') {
                      return [
                        formatCurrency(num, currencyCode),
                        'Stage Value',
                      ];
                    }
                    return [num, 'Deals'];
                  }}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullStageName ?? ''
                  }
                  contentStyle={{
                    borderRadius: '0.5rem',
                    borderColor: '#e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="totalValue"
                  name="totalValue"
                  fill="#4f46e5"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
      )}

      {/* Leads by Source / Status (Donut Chart) */}
      {showLeadSource && (
      <div className={`rounded-xl border border-slate-200 bg-white p-5 shadow-sm ${leadSourceColClass}`}>
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Lead Source
            </h2>
            <p className="text-xs text-slate-500">
              Accessible leads by {leadGroupBy}
            </p>
          </div>
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setLeadGroupBy('source')}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                leadGroupBy === 'source'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Source
            </button>
            <button
              type="button"
              onClick={() => setLeadGroupBy('status')}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                leadGroupBy === 'status'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Status
            </button>
          </div>
        </div>

        <div className="h-72 w-full min-w-0">
          {!isClient ? (
            <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />
          ) : leadDonutData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              No leads match the current filters.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={leadDonutData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={52}
                  outerRadius={84}
                  paddingAngle={3}
                >
                  {leadDonutData.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={PIE_COLORS[idx % PIE_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => [`${value ?? 0} leads`, 'Count']}
                  contentStyle={{
                    borderRadius: '0.5rem',
                    borderColor: '#e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Legend
                  verticalAlign="bottom"
                  height={48}
                  wrapperStyle={{ fontSize: '11px' }}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
      )}

      {/* Total Revenue / Deal Value Trend (Area Chart) */}
      {showTotalRevenue && (
      <div className={`rounded-xl border border-slate-200 bg-white p-5 shadow-sm ${totalRevenueColClass}`}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Total Revenue
            </h2>
            <p className="text-xs text-slate-500">
              Monthly Open pipeline, Won &amp; Loss revenue ({currencyCode})
            </p>
          </div>
          <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
            Won: {formatCurrency(totalWonRevenue, currencyCode)}
          </span>
        </div>

        <div className="h-64 w-full min-w-0">
          {!isClient ? (
            <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />
          ) : trendData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              No deal trend data for the selected filters.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={trendData}
                margin={{ top: 8, right: 16, left: 4, bottom: 0 }}
              >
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
                    name === 'wonValue'
                      ? 'Won Revenue'
                      : name === 'lostValue'
                        ? 'Loss Revenue'
                        : name === 'openValue'
                          ? 'Open Pipeline'
                          : String(name ?? ''),
                  ]}
                  contentStyle={{
                    borderRadius: '0.5rem',
                    borderColor: '#e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="openValue"
                  name="Open Pipeline"
                  stroke="#4f46e5"
                  fill="#e0e7ff"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="wonValue"
                  name="Won Revenue"
                  stroke="#10b981"
                  fill="#d1fae5"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="lostValue"
                  name="Loss Revenue"
                  stroke="#ef4444"
                  fill="#fee2e2"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
      )}
    </div>
  );
}

export function LeadSourceChartBody({
  leads,
}: {
  leads: Lead[];
}) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [leadGroupBy, setLeadGroupBy] = useState<'source' | 'status'>('source');

  const leadDonutData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const lead of leads) {
      const key = leadGroupBy === 'source' ? lead.leadSource : lead.leadStatus;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, value]) => ({
      name,
      value,
    }));
  }, [leads, leadGroupBy]);

  return (
    <div className="p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          Accessible leads by {leadGroupBy}
        </p>
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setLeadGroupBy('source')}
            className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
              leadGroupBy === 'source'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Source
          </button>
          <button
            type="button"
            onClick={() => setLeadGroupBy('status')}
            className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
              leadGroupBy === 'status'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Status
          </button>
        </div>
      </div>

      <div className="h-64 w-full min-w-0">
        {!isClient ? (
          <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />
        ) : leadDonutData.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-slate-500">
            No leads match the current filters.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%" debounce={60}>
            <PieChart>
              <Pie
                data={leadDonutData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="45%"
                innerRadius={52}
                outerRadius={84}
                paddingAngle={3}
              >
                {leadDonutData.map((entry, idx) => (
                  <Cell
                    key={entry.name}
                    fill={PIE_COLORS[idx % PIE_COLORS.length]}
                  />
                ))}
              </Pie>
              <Tooltip
                formatter={(value) => [`${value ?? 0} leads`, 'Count']}
                contentStyle={{
                  borderRadius: '0.5rem',
                  borderColor: '#e2e8f0',
                  fontSize: '12px',
                }}
              />
              <Legend
                verticalAlign="bottom"
                height={48}
                wrapperStyle={{ fontSize: '11px' }}
              />
            </PieChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

export function TotalRevenueChartBody({
  deals,
  currencyCode,
}: {
  deals: Deal[];
  currencyCode: string;
}) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const totalWonRevenue = useMemo(
    () =>
      deals
        .filter((d) => d.closureStatus === 'Won')
        .reduce((sum, d) => sum + d.dealValue, 0),
    [deals]
  );

  const trendData = useMemo(() => {
    const buckets = new Map<
      string,
      {
        monthKey: string;
        label: string;
        openValue: number;
        wonValue: number;
        lostValue: number;
      }
    >();

    for (const deal of deals) {
      const d = new Date(deal.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        '0'
      )}`;
      const label = d.toLocaleDateString('en-US', {
        month: 'short',
        year: '2-digit',
      });

      const existing = buckets.get(monthKey) ?? {
        monthKey,
        label,
        openValue: 0,
        wonValue: 0,
        lostValue: 0,
      };

      if (deal.closureStatus === 'Won') {
        existing.wonValue += deal.dealValue;
      } else if (deal.closureStatus === 'Lost') {
        existing.lostValue += deal.dealValue;
      } else if (deal.closureStatus === 'Open') {
        existing.openValue += deal.dealValue;
      }

      buckets.set(monthKey, existing);
    }

    return Array.from(buckets.values()).sort((a, b) =>
      a.monthKey.localeCompare(b.monthKey)
    );
  }, [deals]);

  return (
    <div className="p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          Monthly Open pipeline, Won &amp; Loss revenue ({currencyCode})
        </p>
        <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
          Won: {formatCurrency(totalWonRevenue, currencyCode)}
        </span>
      </div>

      <div className="h-64 w-full min-w-0">
        {!isClient ? (
          <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />
        ) : trendData.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-slate-500">
            No deal trend data for the selected filters.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%" debounce={60}>
            <AreaChart
              data={trendData}
              margin={{ top: 8, right: 16, left: 4, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickFormatter={(v: number) =>
                  formatCurrency(v, currencyCode, true)
                }
              />
              <Tooltip
                formatter={(value, name) => [
                  formatCurrency(Number(value ?? 0), currencyCode),
                  name === 'wonValue'
                    ? 'Won Revenue'
                    : name === 'lostValue'
                      ? 'Loss Revenue'
                      : name === 'openValue'
                        ? 'Open Pipeline'
                        : String(name ?? ''),
                ]}
                contentStyle={{
                  borderRadius: '0.5rem',
                  borderColor: '#e2e8f0',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Area
                type="monotone"
                dataKey="openValue"
                name="Open Pipeline"
                stroke="#4f46e5"
                fill="#e0e7ff"
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="wonValue"
                name="Won Revenue"
                stroke="#10b981"
                fill="#d1fae5"
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="lostValue"
                name="Loss Revenue"
                stroke="#ef4444"
                fill="#fee2e2"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

export function MonthlySalesChartBody({
  deals,
  currencyCode,
}: {
  deals: Deal[];
  currencyCode: string;
}) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const monthlyData = useMemo(() => {
    const buckets = new Map<
      string,
      { monthKey: string; label: string; wonValue: number; wonCount: number }
    >();

    for (const deal of deals) {
      if (deal.closureStatus !== 'Won') continue;
      const dateStr = deal.closedAt || deal.updatedAt || deal.createdAt;
      const d = new Date(dateStr);
      if (Number.isNaN(d.getTime())) continue;
      const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        '0'
      )}`;
      const label = d.toLocaleDateString('en-US', {
        month: 'short',
        year: '2-digit',
      });

      const existing = buckets.get(monthKey) ?? {
        monthKey,
        label,
        wonValue: 0,
        wonCount: 0,
      };
      existing.wonValue += deal.dealValue;
      existing.wonCount += 1;
      buckets.set(monthKey, existing);
    }

    return Array.from(buckets.values()).sort((a, b) =>
      a.monthKey.localeCompare(b.monthKey)
    );
  }, [deals]);

  const totalMonthlySales = useMemo(
    () => monthlyData.reduce((sum, m) => sum + m.wonValue, 0),
    [monthlyData]
  );

  return (
    <div className="p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          Monthly closed-won sales revenue ({currencyCode})
        </p>
        <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
          Total: {formatCurrency(totalMonthlySales, currencyCode)}
        </span>
      </div>

      <div className="h-64 w-full min-w-0">
        {!isClient ? (
          <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />
        ) : monthlyData.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-slate-500">
            No won sales data for the current filters.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%" debounce={60}>
            <BarChart
              data={monthlyData}
              margin={{ top: 8, right: 16, left: 4, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickFormatter={(v: number) =>
                  formatCurrency(v, currencyCode, true)
                }
              />
              <Tooltip
                formatter={(value) => [
                  formatCurrency(Number(value ?? 0), currencyCode),
                  'Monthly Sales',
                ]}
                contentStyle={{
                  borderRadius: '0.5rem',
                  borderColor: '#e2e8f0',
                  fontSize: '12px',
                }}
              />
              <Bar
                dataKey="wonValue"
                name="Monthly Sales"
                fill="#10b981"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

export function SalesPipelineOverviewBody({
  deals,
  pipelines,
  currencyCode,
}: {
  deals: Deal[];
  pipelines: Pipeline[];
  currencyCode: string;
}) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const stageChartData = useMemo(() => {
    const stages = pipelines
      .filter((p) => !p.isArchived)
      .flatMap((p) => p.stages)
      .filter((s) => !s.isArchived)
      .sort((a, b) => a.stageOrder - b.stageOrder);

    return stages.map((stage) => {
      const stageDeals = deals.filter((d) => d.dealStageId === stage.id);
      const totalValue = stageDeals.reduce((sum, d) => sum + d.dealValue, 0);
      return {
        stageName:
          stage.stageName.length > 16
            ? `${stage.stageName.slice(0, 15)}…`
            : stage.stageName,
        fullStageName: stage.stageName,
        dealCount: stageDeals.length,
        totalValue,
      };
    });
  }, [deals, pipelines]);

  return (
    <div className="p-5">
      <p className="mb-3 text-xs text-slate-500">
        Deal value ({currencyCode}) &amp; count across active pipeline stages
      </p>

      <div className="h-64 w-full min-w-0">
        {!isClient ? (
          <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />
        ) : stageChartData.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-slate-500">
            No pipeline stage data for the current filters.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%" debounce={60}>
            <BarChart
              data={stageChartData}
              margin={{ top: 8, right: 12, left: 4, bottom: 16 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="stageName"
                tick={{ fontSize: 11, fill: '#64748b' }}
                interval={0}
                angle={-12}
                textAnchor="end"
                height={48}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickFormatter={(v: number) =>
                  formatCurrency(v, currencyCode, true)
                }
              />
              <Tooltip
                formatter={(value) => [
                  formatCurrency(Number(value ?? 0), currencyCode),
                  'Stage Value',
                ]}
                labelFormatter={(_, payload) =>
                  payload?.[0]?.payload?.fullStageName ?? ''
                }
                contentStyle={{
                  borderRadius: '0.5rem',
                  borderColor: '#e2e8f0',
                  fontSize: '12px',
                }}
              />
              <Bar
                dataKey="totalValue"
                name="Stage Value"
                fill="#4f46e5"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
