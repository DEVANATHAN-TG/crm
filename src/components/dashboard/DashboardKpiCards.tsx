'use client';

import React from 'react';
import { formatCurrency } from '@/lib/formatters';
import { DashboardKpiKey } from '@/store/slices/uiSlice';

interface DashboardKpiCardsProps {
  visibleKpis: DashboardKpiKey[];
  currencyCode: string;
  totalLeads: number;
  totalDeals: number;
  openDealsValue: number;
  totalTasksCount: number;
  totalPendingTasksCount: number;
  todayTasksCount: number;
  todayPendingTasksCount: number;
  totalMeetingsCount: number;
  todayMeetingsCount: number;
}

export function DashboardKpiCards({
  visibleKpis,
  currencyCode,
  totalLeads,
  totalDeals,
  openDealsValue,
  totalTasksCount,
  totalPendingTasksCount,
  todayTasksCount,
  todayPendingTasksCount,
  totalMeetingsCount,
  todayMeetingsCount,
}: DashboardKpiCardsProps) {
  if (visibleKpis.length === 0) return null;

  const gridColsClass =
    visibleKpis.length === 1
      ? 'grid-cols-1'
      : visibleKpis.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : visibleKpis.length === 3
          ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4';

  const cardClass =
    'rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5';

  const cardMap: Record<DashboardKpiKey, React.ReactNode> = {
    totalLeads: (
      <div key="totalLeads" className={cardClass}>
        <p className="text-[13px] font-medium text-[var(--text-secondary)]">
          Total Leads
        </p>
        <p className="mt-2.5 text-[28px] font-semibold leading-none tracking-tight tabular-nums text-[var(--text-primary)]">
          {totalLeads}
        </p>
        <p className="mt-2 text-xs text-[var(--text-muted)]">
          Active leads in view
        </p>
      </div>
    ),
    totalDeals: (
      <div key="totalDeals" className={cardClass}>
        <p className="text-[13px] font-medium text-[var(--text-secondary)]">
          Total Deals
        </p>
        <p className="mt-2.5 text-[28px] font-semibold leading-none tracking-tight tabular-nums text-[var(--text-primary)]">
          {totalDeals}
        </p>
        <p className="mt-2 text-xs tabular-nums text-[var(--text-muted)]">
          Open value: {formatCurrency(openDealsValue, currencyCode)}
        </p>
      </div>
    ),
    totalTasks: (
      <div key="totalTasks" className={cardClass}>
        <p className="text-[13px] font-medium text-[var(--text-secondary)]">
          Total Tasks
        </p>
        <p className="mt-2.5 text-[28px] font-semibold leading-none tracking-tight tabular-nums text-[var(--text-primary)]">
          {totalTasksCount}
        </p>
        <p className="mt-2 text-xs tabular-nums text-[var(--text-muted)]">
          {totalPendingTasksCount} open tasks
        </p>
      </div>
    ),
    todayTasks: (
      <div key="todayTasks" className={cardClass}>
        <p className="text-[13px] font-medium text-[var(--text-secondary)]">
          Today&apos;s Tasks
        </p>
        <p className="mt-2.5 text-[28px] font-semibold leading-none tracking-tight tabular-nums text-[var(--text-primary)]">
          {todayTasksCount}
        </p>
        <p className="mt-2 text-xs tabular-nums text-[var(--text-muted)]">
          {todayPendingTasksCount} pending today
        </p>
      </div>
    ),
    totalMeetings: (
      <div key="totalMeetings" className={cardClass}>
        <p className="text-[13px] font-medium text-[var(--text-secondary)]">
          Total Meetings
        </p>
        <p className="mt-2.5 text-[28px] font-semibold leading-none tracking-tight tabular-nums text-[var(--text-primary)]">
          {totalMeetingsCount}
        </p>
        <p className="mt-2 text-xs text-[var(--text-muted)]">
          All meetings in view
        </p>
      </div>
    ),
    todayMeetings: (
      <div key="todayMeetings" className={cardClass}>
        <p className="text-[13px] font-medium text-[var(--text-secondary)]">
          Today&apos;s Meetings
        </p>
        <p className="mt-2.5 text-[28px] font-semibold leading-none tracking-tight tabular-nums text-[var(--text-primary)]">
          {todayMeetingsCount}
        </p>
        <p className="mt-2 text-xs text-[var(--text-muted)]">
          Scheduled for today
        </p>
      </div>
    ),
  };

  return (
    <div className={`grid gap-4 ${gridColsClass}`}>
      {visibleKpis.map((key) => cardMap[key])}
    </div>
  );
}
