'use client';

import React, { useMemo, useSyncExternalStore } from 'react';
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
import { Company, Deal, Lead, Pipeline, TaskItem } from '@/types/crm';
import { formatCurrency } from '@/lib/formatters';
import { ChartSkeleton } from '@/components/ui';
import {
  EmployeeLeaderboardRow,
  LeadSourcePoint,
  ReportCategory,
} from './reportHelpers';

interface ReportChartSectionProps {
  reportType: ReportCategory;
  currencyCode: string;
  leads: Lead[];
  customers: Company[];
  deals: Deal[];
  pipelines: Pipeline[];
  followUps: TaskItem[];
  employeeLeaderboard: EmployeeLeaderboardRow[];
  leadConversionRows: LeadSourcePoint[];
}

const CHART_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--status-lost)',
];

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-md)',
  boxShadow: 'var(--shadow-popover)',
  color: 'var(--text-primary)',
  fontSize: '12px',
};

const emptySubscribe = () => () => {};

export function ReportChartSection({
  reportType,
  currencyCode,
  leads,
  customers,
  deals,
  pipelines,
  followUps,
  employeeLeaderboard,
  leadConversionRows,
}: ReportChartSectionProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  // Leads: Status & Source distribution
  const leadStatusData = useMemo(() => {
    const counts = new Map<string, number>();
    leads.forEach((l) =>
      counts.set(l.leadStatus, (counts.get(l.leadStatus) ?? 0) + 1)
    );
    return Array.from(counts.entries()).map(([name, value]) => ({
      name,
      value,
    }));
  }, [leads]);

  const leadSourceData = useMemo(() => {
    const counts = new Map<string, number>();
    leads.forEach((l) =>
      counts.set(l.leadSource, (counts.get(l.leadSource) ?? 0) + 1)
    );
    return Array.from(counts.entries()).map(([name, value]) => ({
      name,
      value,
    }));
  }, [leads]);

  // Customers: Top companies by Won Revenue / Deal Count
  const customerChartData = useMemo(() => {
    return customers
      .map((c) => {
        const companyDeals = deals.filter((d) => d.companyId === c.id);
        const wonRevenue = companyDeals
          .filter((d) => d.closureStatus === 'Won')
          .reduce((sum, d) => sum + d.dealValue, 0);
        const openValue = companyDeals
          .filter((d) => d.closureStatus === 'Open')
          .reduce((sum, d) => sum + d.dealValue, 0);
        return {
          name:
            c.companyName.length > 16
              ? `${c.companyName.slice(0, 15)}…`
              : c.companyName,
          wonRevenue,
          openValue,
        };
      })
      .sort((a, b) => b.wonRevenue + b.openValue - (a.wonRevenue + a.openValue))
      .slice(0, 8);
  }, [customers, deals]);

  // Sales: Stage Breakdown & Monthly Revenue Trend
  const salesStageData = useMemo(() => {
    const stages = pipelines
      .filter((p) => !p.isArchived)
      .flatMap((p) => p.stages)
      .filter((s) => !s.isArchived)
      .sort((a, b) => a.stageOrder - b.stageOrder);

    return stages
      .map((st) => {
        const stDeals = deals.filter((d) => d.dealStageId === st.id);
        return {
          name:
            st.stageName.length > 14
              ? `${st.stageName.slice(0, 13)}…`
              : st.stageName,
          value: stDeals.reduce((sum, d) => sum + d.dealValue, 0),
          count: stDeals.length,
        };
      })
      .filter((s) => s.count > 0 || s.value > 0);
  }, [deals, pipelines]);

  const salesTrendData = useMemo(() => {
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
      if (deal.closureStatus === 'Won') existing.wonValue += deal.dealValue;
      else if (deal.closureStatus === 'Lost')
        existing.lostValue += deal.dealValue;
      else existing.openValue += deal.dealValue;
      buckets.set(monthKey, existing);
    }
    return Array.from(buckets.values()).sort((a, b) =>
      a.monthKey.localeCompare(b.monthKey)
    );
  }, [deals]);

  // Employee Performance: Won Revenue vs Open Pipeline
  const employeeChartData = useMemo(() => {
    return employeeLeaderboard.map((e) => ({
      name: e.fullName.split(' ')[0] || e.fullName,
      wonRevenue: e.wonRevenue,
      openPipeline: e.openPipelineValue,
    }));
  }, [employeeLeaderboard]);

  // FollowUps: Status & Priority distribution
  const followUpStatusData = useMemo(() => {
    const counts = new Map<string, number>();
    followUps.forEach((t) =>
      counts.set(t.status, (counts.get(t.status) ?? 0) + 1)
    );
    return Array.from(counts.entries()).map(([name, value]) => ({
      name,
      value,
    }));
  }, [followUps]);

  const followUpPriorityData = useMemo(() => {
    const counts = new Map<string, number>();
    followUps.forEach((t) =>
      counts.set(t.priority, (counts.get(t.priority) ?? 0) + 1)
    );
    return Array.from(counts.entries()).map(([name, value]) => ({
      name,
      value,
    }));
  }, [followUps]);

  const renderPlaceholder = () => (
    <ChartSkeleton heightClassName="h-56" className="border-0 p-0" />
  );

  const renderEmpty = (msg: string) => (
    <div className="flex h-64 items-center justify-center text-xs text-[var(--text-muted)]">
      {msg}
    </div>
  );

  if (reportType === 'Leads') {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <h3 className="mb-1 text-sm font-semibold text-[var(--text-primary)]">
            Leads by Status
          </h3>
          <p className="mb-3 text-xs text-[var(--text-secondary)]">
            Distribution across pipeline stages
          </p>
          <div className="h-64 w-full min-w-0">
            {!isClient ? (
              renderPlaceholder()
            ) : leadStatusData.length === 0 ? (
              renderEmpty('No leads match the current filters.')
            ) : (
              <ResponsiveContainer width="100%" height="100%" debounce={60}>
                <BarChart
                  data={leadStatusData}
                  margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                  />
                  <Tooltip
                    formatter={(v) => [`${v ?? 0} leads`, 'Count']}
                    contentStyle={TOOLTIP_STYLE}
                  />
                  <Bar
                    dataKey="value"
                    name="Leads"
                    fill="var(--chart-1)"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <h3 className="mb-1 text-sm font-semibold text-[var(--text-primary)]">
            Leads by Source
          </h3>
          <p className="mb-3 text-xs text-[var(--text-secondary)]">
            Lead acquisition channels
          </p>
          <div className="h-64 w-full min-w-0">
            {!isClient ? (
              renderPlaceholder()
            ) : leadSourceData.length === 0 ? (
              renderEmpty('No leads match the current filters.')
            ) : (
              <ResponsiveContainer width="100%" height="100%" debounce={60}>
                <PieChart>
                  <Pie
                    data={leadSourceData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="45%"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={3}
                  >
                    {leadSourceData.map((entry, idx) => (
                      <Cell
                        key={entry.name}
                        fill={CHART_COLORS[idx % CHART_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(v) => [`${v ?? 0} leads`, 'Count']}
                    contentStyle={TOOLTIP_STYLE}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (reportType === 'Customers') {
    return (
      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <h3 className="mb-1 text-sm font-semibold text-[var(--text-primary)]">
          Customer Revenue &amp; Open Pipeline
        </h3>
        <p className="mb-3 text-xs text-[var(--text-secondary)]">
          Top customers by deal value ({currencyCode})
        </p>
        <div className="h-64 w-full min-w-0">
          {!isClient ? (
            renderPlaceholder()
          ) : customerChartData.length === 0 ? (
            renderEmpty('No customer data matches the current filters.')
          ) : (
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <BarChart
                data={customerChartData}
                margin={{ top: 8, right: 12, left: 4, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis
                  dataKey="name"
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
                    String(name ?? ''),
                  ]}
                  contentStyle={TOOLTIP_STYLE}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="wonRevenue"
                  name="Won Revenue"
                  fill="var(--chart-5)"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="openValue"
                  name="Open Pipeline"
                  fill="var(--chart-1)"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    );
  }

  if (reportType === 'Sales') {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <h3 className="mb-1 text-sm font-semibold text-[var(--text-primary)]">
            Deal Value by Stage
          </h3>
          <p className="mb-3 text-xs text-[var(--text-secondary)]">
            Active pipeline stages ({currencyCode})
          </p>
          <div className="h-64 w-full min-w-0">
            {!isClient ? (
              renderPlaceholder()
            ) : salesStageData.length === 0 ? (
              renderEmpty('No sales data matches the current filters.')
            ) : (
              <ResponsiveContainer width="100%" height="100%" debounce={60}>
                <BarChart
                  data={salesStageData}
                  margin={{ top: 8, right: 12, left: 4, bottom: 12 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    tickFormatter={(v: number) =>
                      formatCurrency(v, currencyCode, true)
                    }
                  />
                  <Tooltip
                    formatter={(v) => [
                      formatCurrency(Number(v ?? 0), currencyCode),
                      'Stage Value',
                    ]}
                    contentStyle={TOOLTIP_STYLE}
                  />
                  <Bar
                    dataKey="value"
                    name="Stage Value"
                    fill="var(--chart-1)"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <h3 className="mb-1 text-sm font-semibold text-[var(--text-primary)]">
            Revenue Trend
          </h3>
          <p className="mb-3 text-xs text-[var(--text-secondary)]">
            Open Pipeline, Won &amp; Loss Revenue ({currencyCode})
          </p>
          <div className="h-64 w-full min-w-0">
            {!isClient ? (
              renderPlaceholder()
            ) : salesTrendData.length === 0 ? (
              renderEmpty('No trend data matches the current filters.')
            ) : (
              <ResponsiveContainer width="100%" height="100%" debounce={60}>
                <AreaChart
                  data={salesTrendData}
                  margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                >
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
                      String(name ?? ''),
                    ]}
                    contentStyle={TOOLTIP_STYLE}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="openValue"
                    name="Open Pipeline"
                    stroke="var(--chart-1)"
                    fill="rgba(15, 118, 110, 0.14)"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="wonValue"
                    name="Won Revenue"
                    stroke="var(--chart-5)"
                    fill="rgba(47, 133, 90, 0.14)"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="lostValue"
                    name="Loss Revenue"
                    stroke="var(--status-lost)"
                    fill="rgba(192, 57, 43, 0.14)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (reportType === 'EmployeePerformance') {
    return (
      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <h3 className="mb-1 text-sm font-semibold text-[var(--text-primary)]">
          Employee Revenue &amp; Pipeline Comparison
        </h3>
        <p className="mb-3 text-xs text-[var(--text-secondary)]">
          Won Revenue vs Open Pipeline per employee ({currencyCode})
        </p>
        <div className="h-64 w-full min-w-0">
          {!isClient ? (
            renderPlaceholder()
          ) : employeeChartData.length === 0 ? (
            renderEmpty('No employee performance data.')
          ) : (
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <BarChart
                data={employeeChartData}
                margin={{ top: 8, right: 12, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis
                  dataKey="name"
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
                    String(name ?? ''),
                  ]}
                  contentStyle={TOOLTIP_STYLE}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="wonRevenue"
                  name="Won Revenue"
                  fill="var(--chart-5)"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="openPipeline"
                  name="Open Pipeline"
                  fill="var(--chart-1)"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    );
  }

  if (reportType === 'LeadConversion') {
    return (
      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <h3 className="mb-1 text-sm font-semibold text-[var(--text-primary)]">
          Lead Conversion by Source
        </h3>
        <p className="mb-3 text-xs text-[var(--text-secondary)]">
          Total leads vs converted leads across sources
        </p>
        <div className="h-64 w-full min-w-0">
          {!isClient ? (
            renderPlaceholder()
          ) : leadConversionRows.length === 0 ? (
            renderEmpty('No conversion data matches the current filters.')
          ) : (
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <BarChart
                data={leadConversionRows}
                margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis
                  dataKey="source"
                  tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="totalLeads"
                  name="Total Leads"
                  fill="var(--chart-1)"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="convertedCount"
                  name="Converted"
                  fill="var(--chart-5)"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    );
  }

  // FollowUps
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <h3 className="mb-1 text-sm font-semibold text-[var(--text-primary)]">
          Follow-Ups &amp; Tasks by Status
        </h3>
        <p className="mb-3 text-xs text-[var(--text-secondary)]">
          Completion &amp; active breakdown
        </p>
        <div className="h-64 w-full min-w-0">
          {!isClient ? (
            renderPlaceholder()
          ) : followUpStatusData.length === 0 ? (
            renderEmpty('No follow-ups match the current filters.')
          ) : (
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <BarChart
                data={followUpStatusData}
                margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                />
                <Tooltip
                  formatter={(v) => [`${v ?? 0} tasks`, 'Count']}
                  contentStyle={TOOLTIP_STYLE}
                />
                <Bar
                  dataKey="value"
                  name="Tasks"
                  fill="var(--chart-2)"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <h3 className="mb-1 text-sm font-semibold text-[var(--text-primary)]">
          Follow-Ups by Priority
        </h3>
        <p className="mb-3 text-xs text-[var(--text-secondary)]">Priority distribution</p>
        <div className="h-64 w-full min-w-0">
          {!isClient ? (
            renderPlaceholder()
          ) : followUpPriorityData.length === 0 ? (
            renderEmpty('No follow-ups match the current filters.')
          ) : (
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <PieChart>
                <Pie
                  data={followUpPriorityData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={48}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  {followUpPriorityData.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={CHART_COLORS[idx % CHART_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v) => [`${v ?? 0} tasks`, 'Count']}
                  contentStyle={TOOLTIP_STYLE}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}
