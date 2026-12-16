'use client';

import React, { useEffect, useState } from 'react';
import {
  Phone,
  Mail,
  Calendar,
  MessageCircle,
  FileText,
  History,
} from 'lucide-react';
import {
  CustomerInteraction,
  Employee,
  HistoryRecord,
} from '@/types/crm';
import { formatRelativeTime } from '@/lib/formatters';

interface RecentActivityWidgetProps {
  interactions: CustomerInteraction[];
  histories: HistoryRecord[];
  employees: Employee[];
  timeZone: string;
}

type CombinedFeedItem =
  | {
    kind: 'interaction';
    id: string;
    timestamp: string;
    performedBy: string;
    data: CustomerInteraction;
  }
  | {
    kind: 'history';
    id: string;
    timestamp: string;
    performedBy: string;
    data: HistoryRecord;
  };

const CHANNEL_ICON: Record<CustomerInteraction['channel'], React.ElementType> = {
  Call: Phone,
  Email: Mail,
  Meeting: Calendar,
  WhatsApp: MessageCircle,
  Note: FileText,
};

export function RecentActivityWidget({
  interactions,
  histories,
  employees,
  timeZone,
}: RecentActivityWidgetProps) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);
  const getEmployeeName = (employeeId: string) =>
    employees.find((e) => e.id === employeeId)?.fullName ?? employeeId;

  const feed: CombinedFeedItem[] = [
    ...interactions.map((item) => ({
      kind: 'interaction' as const,
      id: item.id,
      timestamp: item.occurredAt,
      performedBy: item.performedBy,
      data: item,
    })),
    ...histories.map((item) => ({
      kind: 'history' as const,
      id: item.id,
      timestamp: item.createdAt,
      performedBy: item.performedBy,
      data: item,
    })),
  ]
    .sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    )
    .slice(0, 8);

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
      <div className="border-b border-[var(--border)] px-5 py-4">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          Recent Activity Feed
        </h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Latest scoped customer interactions &amp; append-only entity histories
        </p>
      </div>

      {feed.length === 0 ? (
        <p className="px-5 py-8 text-center text-xs text-[var(--text-secondary)]">
          No recent activity under the current scope and filters.
        </p>
      ) : (
        <div className="divide-y divide-[var(--border)]">
          {feed.map((entry) => {
            if (entry.kind === 'interaction') {
              const Icon = CHANNEL_ICON[entry.data.channel] ?? FileText;
              return (
                <div
                  key={`int-${entry.id}`}
                  className="flex items-start gap-3 px-5 py-3.5"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-tint)] text-[var(--accent)]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        {entry.data.channel} ({entry.data.direction})
                      </p>
                      <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                        {formatRelativeTime(entry.timestamp, timeZone, now)}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-[var(--text-secondary)]">
                      {entry.data.summary}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      {getEmployeeName(entry.performedBy)} · {entry.data.entityType}
                    </p>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={`hist-${entry.id}`}
                className="flex items-start gap-3 px-5 py-3.5"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]">
                  <History className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      {entry.data.actionType}
                    </p>
                    <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                      {formatRelativeTime(entry.timestamp, timeZone, now)}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-[var(--text-secondary)]">
                    {entry.data.newValue ?? entry.data.previousValue ?? 'Updated'}
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                    {getEmployeeName(entry.performedBy)} · {entry.data.entityType}{' '}
                    History
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
