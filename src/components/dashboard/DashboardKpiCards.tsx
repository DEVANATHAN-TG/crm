'use client';

import React from 'react';
import {
  Briefcase,
  Calendar,
  CalendarCheck,
  CheckSquare,
  ListTodo,
  Users,
} from 'lucide-react';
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

  const cardMap: Record<DashboardKpiKey, React.ReactNode> = {
    totalLeads: (
      <div
        key="totalLeads"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-slate-600">Total Leads</p>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
            <Users className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-3 text-3xl font-bold text-slate-900">{totalLeads}</p>
        <p className="mt-1.5 text-xs text-slate-500">Active leads in view</p>
      </div>
    ),
    totalDeals: (
      <div
        key="totalDeals"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-slate-600">Total Deals</p>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Briefcase className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-3 text-3xl font-bold text-slate-900">{totalDeals}</p>
        <p className="mt-1.5 text-xs text-slate-500">
          Open value: {formatCurrency(openDealsValue, currencyCode)}
        </p>
      </div>
    ),
    totalTasks: (
      <div
        key="totalTasks"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-slate-600">Total Tasks</p>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
            <ListTodo className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-3 text-3xl font-bold text-slate-900">
          {totalTasksCount}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          {totalPendingTasksCount} open tasks
        </p>
      </div>
    ),
    todayTasks: (
      <div
        key="todayTasks"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-slate-600">
            Today&apos;s Tasks
          </p>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
            <CheckSquare className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-3 text-3xl font-bold text-slate-900">
          {todayTasksCount}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          {todayPendingTasksCount} pending today
        </p>
      </div>
    ),
    totalMeetings: (
      <div
        key="totalMeetings"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-slate-600">Total Meetings</p>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-600">
            <Calendar className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-3 text-3xl font-bold text-slate-900">
          {totalMeetingsCount}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">All meetings in view</p>
      </div>
    ),
    todayMeetings: (
      <div
        key="todayMeetings"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-slate-600">
            Today&apos;s Meetings
          </p>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <CalendarCheck className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-3 text-3xl font-bold text-slate-900">
          {todayMeetingsCount}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">Scheduled for today</p>
      </div>
    ),
  };

  return (
    <div className={`grid gap-4 ${gridColsClass}`}>
      {visibleKpis.map((key) => cardMap[key])}
    </div>
  );
}
