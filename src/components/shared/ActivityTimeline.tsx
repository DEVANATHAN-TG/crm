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
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('interactions')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'interactions'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Customer Interactions ({interactions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'history'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Append-Only History ({histories.length})
          </button>
        </div>

        {onLogInteraction && canLogInteraction && (
          <button
            type="button"
            onClick={onLogInteraction}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Log Interaction
          </button>
        )}
      </div>

      <div className="p-5">
        {activeTab === 'interactions' ? (
          interactions.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No customer interactions logged yet.
            </p>
          ) : (
            <div className="space-y-4">
              {interactions.map((item) => {
                const Icon = CHANNEL_ICON[item.channel] ?? FileText;
                return (
                  <div
                    key={item.id}
                    className="flex gap-3 rounded-lg border border-slate-100 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            {item.channel}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                            {item.direction === 'Outbound' && (
                              <ArrowUpRight className="h-3 w-3 text-indigo-600" />
                            )}
                            {item.direction === 'Inbound' && (
                              <ArrowDownLeft className="h-3 w-3 text-emerald-600" />
                            )}
                            {item.direction === 'Internal' && (
                              <Lock className="h-3 w-3 text-amber-600" />
                            )}
                            {item.direction}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500">
                          {formatDateTime(item.occurredAt, timeZone)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm text-slate-700">
                        {item.summary}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Logged by {getEmployeeName(item.performedBy)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : histories.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            No history records available.
          </p>
        ) : (
          <div className="relative space-y-4 border-l-2 border-slate-200 pl-5">
            {histories.map((record) => (
              <div key={record.id} className="relative">
                <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-indigo-600 ring-4 ring-white" />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">
                    {record.actionType}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {formatDateTime(record.createdAt, timeZone)}
                  </span>
                </div>
                {(record.previousValue || record.newValue) && (
                  <div className="mt-1 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    {record.previousValue && (
                      <p className="text-slate-500">
                        <span className="font-medium">From:</span>{' '}
                        {record.previousValue}
                      </p>
                    )}
                    {record.newValue && (
                      <p>
                        <span className="font-medium text-slate-700">To:</span>{' '}
                        {record.newValue}
                      </p>
                    )}
                  </div>
                )}
                <p className="mt-1 text-[11px] text-slate-500">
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
