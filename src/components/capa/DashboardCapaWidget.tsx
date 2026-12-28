'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ShieldAlert, Wrench } from 'lucide-react';
import { capaApi, CapaAnalyticsResponse } from '@/lib/api/capa';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';

export function DashboardCapaWidget() {
  const permissions = useAppSelector(selectCurrentPermissions);
  const canViewCapa = hasAction(permissions, 'Capa', 'View');

  const [data, setData] = useState<CapaAnalyticsResponse | null>(null);

  useEffect(() => {
    if (!canViewCapa) return;
    const controller = new AbortController();
    capaApi
      .getAnalytics({}, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setData(res);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [canViewCapa]);

  if (!canViewCapa || !data) return null;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Link
          href="/capa?tab=issues"
          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 transition-colors hover:border-[var(--accent)]/40"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Open Issues
            </p>
            <ShieldAlert className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {data.openIssues}
          </p>
        </Link>

        <Link
          href="/capa?tab=capas"
          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 transition-colors hover:border-[var(--accent)]/40"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Open CAPAs
            </p>
            <Wrench className="h-4 w-4 text-blue-500" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {data.openCapas}
          </p>
        </Link>

        <Link
          href="/capa?tab=capas"
          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 transition-colors hover:border-[var(--accent)]/40"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Overdue CAPA Actions
            </p>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {data.overdueActions}
          </p>
        </Link>
      </div>

      {data.topRecurringProblems.length > 0 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Top Recurring Problems
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                CAPAs ranked by linked support issues
              </p>
            </div>
            <Link
              href="/capa?tab=capas"
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              View all CAPAs
            </Link>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {data.topRecurringProblems.slice(0, 5).map((row) => (
              <Link
                key={row.capaId}
                href={`/capa/capas/${row.capaId}`}
                className="flex items-center justify-between gap-3 px-5 py-3 text-xs hover:bg-[var(--surface-subtle)]"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[var(--text-primary)]">
                    {row.capaNumber} — {row.title}
                  </p>
                  <p className="text-[var(--text-muted)]">
                    {row.serviceType} · {row.category} · {row.affectedCompanies}{' '}
                    client(s)
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {row.recurrenceCount > 0 && (
                    <span className="rounded-full border border-red-200 bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                      Recurred x{row.recurrenceCount}
                    </span>
                  )}
                  <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {row.issueCount} issue(s)
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
