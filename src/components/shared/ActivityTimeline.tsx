'use client';

import React, { useState } from 'react';
import {
  Phone,
  Mail,
  Calendar,
  MessageCircle,
  FileText,
  History,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  Lock,
} from 'lucide-react';
import { CustomerInteraction, HistoryRecord } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import { formatDateTime } from '@/lib/formatters';
import { Button } from '@/components/ui';

interface ActivityTimelineProps {
  histories: HistoryRecord[];
  interactions: CustomerInteraction[];
  onLogInteraction?: () => void;
  canLogInteraction?: boolean;
}

const CHANNEL_ICON: Record<CustomerInteraction['channel'], React.ElementType> = {
  Call: Phone,
  Email: Mail,
  Meeting: Calendar,
  WhatsApp: MessageCircle,
  Note: FileText,
};

export function ActivityTimeline({
  histories,
  interactions,
  onLogInteraction,
  canLogInteraction = true,
}: ActivityTimelineProps) {
  const timeZone = useAppSelector((s) => s.workspace.workspace.timeZone);
  const employees = useAppSelector((s) => s.employees.employees);
  const [activeTab, setActiveTab] = useState<'interactions' | 'history'>(
    'interactions'
  );

  const getEmployeeName = (employeeId: string): string =>
    employees.find((e) => e.id === employeeId)?.fullName ?? employeeId;

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
        <div className="flex items-center gap-0.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
          <button
            type="button"
            onClick={() => setActiveTab('interactions')}
            className={`rounded-[4px] px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'interactions'
                ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Customer Interactions ({interactions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'history'
                ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Append-Only History ({histories.length})
          </button>
        </div>

        {onLogInteraction && canLogInteraction && (
          <Button
            type="button"
            variant="primary"
            size="sm"
            icon={<Plus className="h-3.5 w-3.5" />}
            onClick={onLogInteraction}
          >
            Log Interaction
          </Button>
        )}
      </div>

      <div className="p-5">
        {activeTab === 'interactions' ? (
          interactions.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--text-muted)]">
              No customer interactions logged yet.
            </p>
          ) : (
            <div className="space-y-3">
              {interactions.map((item) => {
                const Icon = CHANNEL_ICON[item.channel] ?? FileText;
                return (
                  <div
                    key={item.id}
                    className="flex gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[var(--text-primary)]">
                            {item.channel}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                            {item.direction === 'Outbound' && (
                              <ArrowUpRight className="h-3 w-3 text-[var(--accent)]" />
                            )}
                            {item.direction === 'Inbound' && (
                              <ArrowDownLeft className="h-3 w-3 text-[var(--status-won)]" />
                            )}
                            {item.direction === 'Internal' && (
                              <Lock className="h-3 w-3 text-[var(--status-proposal)]" />
                            )}
                            {item.direction}
                          </span>
                        </div>
                        <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                          {formatDateTime(item.occurredAt, timeZone)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm text-[var(--text-primary)]">
                        {item.summary}
                      </p>
                      <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                        Logged by {getEmployeeName(item.performedBy)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : histories.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--text-muted)]">
            No history records available.
          </p>
        ) : (
          <div className="relative space-y-4 border-l-2 border-[var(--border)] pl-5">
            {histories.map((record) => (
              <div key={record.id} className="relative">
                <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-[var(--accent)] ring-4 ring-[var(--surface)]" />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {record.actionType}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {formatDateTime(record.createdAt, timeZone)}
                  </span>
                </div>
                {(record.previousValue || record.newValue) && (
                  <div className="mt-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                    {record.previousValue && (
                      <p className="text-[var(--text-muted)]">
                        <span className="font-medium">From:</span>{' '}
                        {record.previousValue}
                      </p>
                    )}
                    {record.newValue && (
                      <p>
                        <span className="font-medium text-[var(--text-primary)]">
                          To:
                        </span>{' '}
                        {record.newValue}
                      </p>
                    )}
                  </div>
                )}
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  Performed by {getEmployeeName(record.performedBy)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
