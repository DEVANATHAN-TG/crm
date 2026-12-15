'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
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
import { Lead } from '@/types/crm';
import { formatCurrency } from '@/lib/formatters';
import { Pagination } from '@/components/shared/Pagination';
import { EmployeeLeaderboardRow } from './reportHelpers';

export interface EmployeePerformanceTabProps {
  leaderboard: EmployeeLeaderboardRow[];
  currencyCode: string;
  leads?: Lead[];
}

const emptySubscribe = () => () => {};

function shortenName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return name;
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

export function EmployeePerformanceTab({
  leaderboard,
  currencyCode,
  leads,
}: EmployeePerformanceTabProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const totalPages = Math.max(1, Math.ceil(leaderboard.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedLeaderboard = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return leaderboard.slice(start, start + pageSize);
  }, [leaderboard, safePage, pageSize]);

  const convertedLeadsByEmployee = useMemo(() => {
    const map = new Map<string, number>();
    if (!leads) return map;

    for (const lead of leads) {
      if (lead.isArchived) continue;
      const isConverted =
        Boolean(lead.convertedAt) || lead.leadStatus === 'Won';
      if (!isConverted) continue;
      const ownerId = lead.assignedEmployeeId ?? lead.createdBy;
      if (!ownerId) continue;
      map.set(ownerId, (map.get(ownerId) ?? 0) + 1);
    }
    return map;
  }, [leads]);

  const chartData = useMemo(
    () =>
      leaderboard.map((row) => ({
        employeeId: row.employeeId,
        shortName: shortenName(row.fullName),
        fullName: row.fullName,
        wonRevenue: row.wonRevenue,
        openPipelineValue: row.openPipelineValue,
      })),
    [leaderboard]
  );

  const totals = useMemo(
    () =>
      leaderboard.reduce(
        (acc, row) => {
          const converted = leads
            ? (convertedLeadsByEmployee.get(row.employeeId) ?? 0)
            : row.wonDealsCount;
          return {
            leadsHandled: acc.leadsHandled + row.leadsHandled,
            convertedLeads: acc.convertedLeads + converted,
            openDealsCount: acc.openDealsCount + row.openDealsCount,
            openPipelineValue: acc.openPipelineValue + row.openPipelineValue,
            wonDealsCount: acc.wonDealsCount + row.wonDealsCount,
            wonRevenue: acc.wonRevenue + row.wonRevenue,
            lostDealsCount: acc.lostDealsCount + row.lostDealsCount,
            tasksCompleted: acc.tasksCompleted + row.tasksCompleted,
            tasksOverdue: acc.tasksOverdue + row.tasksOverdue,
            interactionsLogged: acc.interactionsLogged + row.interactionsLogged,
          };
        },
        {
          leadsHandled: 0,
          convertedLeads: 0,
          openDealsCount: 0,
          openPipelineValue: 0,
          wonDealsCount: 0,
          wonRevenue: 0,
          lostDealsCount: 0,
          tasksCompleted: 0,
          tasksOverdue: 0,
          interactionsLogged: 0,
        }
      ),
    [leaderboard, leads, convertedLeadsByEmployee]
  );

  const overallClosed = totals.wonDealsCount + totals.lostDealsCount;
  const overallWinRate =
    overallClosed > 0
      ? Math.round((totals.wonDealsCount / overallClosed) * 1000) / 10
      : 0;

  return (
    <div className="space-y-6">
      {/* Won Revenue vs Open Pipeline BarChart */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Won Revenue vs. Open Pipeline by Employee
            </h2>
            <p className="text-xs text-slate-500">
              Scoped comparison of closed-won revenue and active open pipeline (
              {currencyCode})
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
            {leaderboard.length}{' '}
            {leaderboard.length === 1 ? 'employee' : 'employees'}
          </span>
        </div>

        <div className="h-72 w-full min-w-0">
          {!isClient ? (
            <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />
          ) : chartData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              No employee performance data for the current filters.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 16, left: 4, bottom: 12 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="shortName"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  interval={0}
                  angle={chartData.length > 6 ? -15 : 0}
                  textAnchor={chartData.length > 6 ? 'end' : 'middle'}
                  height={chartData.length > 6 ? 48 : 32}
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
                    const label =
                      name === 'wonRevenue' ? 'Won Revenue' : 'Open Pipeline';
                    return [formatCurrency(num, currencyCode), label];
                  }}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullName ?? ''
                  }
                  contentStyle={{
                    borderRadius: '0.5rem',
                    borderColor: '#e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px' }}
                  formatter={(value) =>
                    value === 'wonRevenue' ? 'Won Revenue' : 'Open Pipeline'
                  }
                />
                <Bar
                  dataKey="wonRevenue"
                  name="wonRevenue"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="openPipelineValue"
                  name="openPipelineValue"
                  fill="#4f46e5"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Employee Performance Leaderboard Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Employee Performance Leaderboard
          </h2>
          <p className="text-xs text-slate-500">
            Lead conversion, pipeline ownership, win rate, task execution, and
            logged customer interactions
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3 text-right">Assigned Leads</th>
                <th className="px-4 py-3 text-right">Converted Leads</th>
                <th className="px-4 py-3 text-right">Open Pipeline</th>
                <th className="px-4 py-3 text-right">Won Revenue</th>
                <th className="px-4 py-3 text-right">Win Rate</th>
                <th className="px-4 py-3 text-right">Tasks (Done / Overdue)</th>
                <th className="px-4 py-3 text-right">Interactions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {paginatedLeaderboard.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-xs text-slate-500"
                  >
                    No employees match the current scope and filters.
                  </td>
                </tr>
              ) : (
                paginatedLeaderboard.map((row) => {
                  const convertedLeads = leads
                    ? (convertedLeadsByEmployee.get(row.employeeId) ?? 0)
                    : row.wonDealsCount;

                  const winBadgeClass =
                    row.winRatePct >= 50
                      ? 'bg-emerald-50 text-emerald-700'
                      : row.winRatePct >= 25
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-slate-100 text-slate-700';

                  return (
                    <tr
                      key={row.employeeId}
                      className="transition-colors hover:bg-slate-50"
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {row.fullName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.designation} · {row.department}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-700">
                        {row.leadsHandled}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-700">
                        {convertedLeads}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-medium text-slate-900">
                          {formatCurrency(row.openPipelineValue, currencyCode)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.openDealsCount}{' '}
                          {row.openDealsCount === 1 ? 'deal' : 'deals'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-semibold text-emerald-700">
                          {formatCurrency(row.wonRevenue, currencyCode)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.wonDealsCount} won
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${winBadgeClass}`}
                        >
                          {row.winRatePct.toFixed(1)}%
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="font-medium text-emerald-700">
                          {row.tasksCompleted}
                        </span>
                        <span className="mx-1 text-slate-400">/</span>
                        <span
                          className={
                            row.tasksOverdue > 0
                              ? 'font-semibold text-rose-600'
                              : 'text-slate-500'
                          }
                        >
                          {row.tasksOverdue}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-700">
                        {row.interactionsLogged}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {leaderboard.length > 0 && (
              <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                <tr>
                  <td className="px-4 py-3">Total ({leaderboard.length})</td>
                  <td className="px-4 py-3 text-right">
                    {totals.leadsHandled}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {totals.convertedLeads}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {formatCurrency(totals.openPipelineValue, currencyCode)}
                  </td>
                  <td className="px-4 py-3 text-right text-emerald-700">
                    {formatCurrency(totals.wonRevenue, currencyCode)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {overallWinRate.toFixed(1)}%
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="text-emerald-700">
                      {totals.tasksCompleted}
                    </span>
                    <span className="mx-1 text-slate-400">/</span>
                    <span
                      className={
                        totals.tasksOverdue > 0
                          ? 'text-rose-600'
                          : 'text-slate-600'
                      }
                    >
                      {totals.tasksOverdue}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {totals.interactionsLogged}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {leaderboard.length > 0 && (
          <Pagination
            page={safePage}
            pageSize={pageSize}
            totalItems={leaderboard.length}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPage(1);
            }}
          />
        )}
      </div>
    </div>
  );
}
