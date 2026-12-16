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
      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Won Revenue vs. Open Pipeline by Employee
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Scoped comparison of closed-won revenue and active open pipeline (
              {currencyCode})
            </p>
          </div>
          <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]">
            {leaderboard.length}{' '}
            {leaderboard.length === 1 ? 'employee' : 'employees'}
          </span>
        </div>

        <div className="h-72 w-full min-w-0">
          {!isClient ? (
            <div className="h-full w-full animate-pulse rounded-[var(--radius-md)] bg-[var(--surface-subtle)]" />
          ) : chartData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
              No employee performance data for the current filters.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 16, left: 4, bottom: 12 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis
                  dataKey="shortName"
                  tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                  interval={0}
                  angle={chartData.length > 6 ? -15 : 0}
                  textAnchor={chartData.length > 6 ? 'end' : 'middle'}
                  height={chartData.length > 6 ? 48 : 32}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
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
                    value === 'wonRevenue' ? 'Won Revenue' : 'Open Pipeline'
                  }
                />
                <Bar
                  dataKey="wonRevenue"
                  name="wonRevenue"
                  fill="var(--chart-5)"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="openPipelineValue"
                  name="openPipelineValue"
                  fill="var(--chart-1)"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Employee Performance Leaderboard Table */}
      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
        <div className="border-b border-[var(--border)] px-5 py-4">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Employee Performance Leaderboard
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Lead conversion, pipeline ownership, win rate, task execution, and
            logged customer interactions
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[var(--border)] text-left text-xs">
            <thead className="bg-[var(--surface-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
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
            <tbody className="divide-y divide-[var(--border)] bg-[var(--surface)]">
              {paginatedLeaderboard.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-xs text-[var(--text-muted)]"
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
                      ? 'bg-[var(--status-won)]/12 text-[var(--status-won)]'
                      : row.winRatePct >= 25
                        ? 'bg-[var(--status-proposal)]/12 text-[var(--status-proposal)]'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)]';

                  return (
                    <tr
                      key={row.employeeId}
                      className="transition-colors hover:bg-[var(--surface-subtle)]"
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium text-[var(--text-primary)]">
                          {row.fullName}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {row.designation} · {row.department}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-[var(--text-secondary)]">
                        {row.leadsHandled}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-[var(--text-secondary)]">
                        {convertedLeads}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-medium text-[var(--text-primary)]">
                          {formatCurrency(row.openPipelineValue, currencyCode)}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {row.openDealsCount}{' '}
                          {row.openDealsCount === 1 ? 'deal' : 'deals'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-semibold text-[var(--status-won)]">
                          {formatCurrency(row.wonRevenue, currencyCode)}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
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
                        <span className="font-medium text-[var(--status-won)]">
                          {row.tasksCompleted}
                        </span>
                        <span className="mx-1 text-[var(--text-muted)]">/</span>
                        <span
                          className={
                            row.tasksOverdue > 0
                              ? 'font-semibold text-[var(--status-lost)]'
                              : 'text-[var(--text-secondary)]'
                          }
                        >
                          {row.tasksOverdue}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-[var(--text-secondary)]">
                        {row.interactionsLogged}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {leaderboard.length > 0 && (
              <tfoot className="border-t border-[var(--border)] bg-[var(--surface-subtle)] font-semibold text-[var(--text-primary)]">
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
                  <td className="px-4 py-3 text-right text-[var(--status-won)]">
                    {formatCurrency(totals.wonRevenue, currencyCode)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {overallWinRate.toFixed(1)}%
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="text-[var(--status-won)]">
                      {totals.tasksCompleted}
                    </span>
                    <span className="mx-1 text-[var(--text-muted)]">/</span>
                    <span
                      className={
                        totals.tasksOverdue > 0
                          ? 'text-[var(--status-lost)]'
                          : 'text-[var(--text-secondary)]'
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
