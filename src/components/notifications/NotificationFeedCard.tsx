'use client';

import React from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Briefcase,
  CheckCircle2,
  Megaphone,
  ShieldAlert,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { NotificationItem } from '@/types/crm';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { formatDateTime, formatRelativeTime } from '@/lib/formatters';

export interface NotificationFeedCardProps {
  notification: NotificationItem;
  timeZone: string;
  now: number | null;
  onSelect: (notification: NotificationItem) => void;
}

const CATEGORY_META: Record<
  NotificationItem['category'],
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  LeadAlert: { label: 'Lead Alert', icon: UserPlus },
  TaskReminder: { label: 'Task Reminder', icon: CheckCircle2 },
  DealUpdate: { label: 'Deal Update', icon: Briefcase },
  SystemAnnouncement: { label: 'System', icon: Megaphone },
  SecurityAlert: { label: 'Security Alert', icon: ShieldAlert },
  PermissionChanged: { label: 'Permission Changed', icon: AlertTriangle },
  AccountChanged: { label: 'Account Changed', icon: UserCheck },
};

export function NotificationFeedCard({
  notification,
  timeZone,
  now,
  onSelect,
}: NotificationFeedCardProps) {
  const categoryMeta = CATEGORY_META[notification.category] ?? {
    label: notification.category,
    icon: Bell,
  };
  const CategoryIcon = categoryMeta.icon;
  const relativeTime = formatRelativeTime(
    notification.createdAt,
    timeZone,
    now
  );
  const exactTime = formatDateTime(notification.createdAt, timeZone);

  return (
    <button
      type="button"
      onClick={() => onSelect(notification)}
      className={`group flex w-full items-start gap-4 rounded-xl border p-4 text-left transition-all ${
        !notification.isRead
          ? 'border-indigo-200 bg-indigo-50/40 shadow-xs hover:border-indigo-300 hover:bg-indigo-50/70'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/80'
      }`}
    >
      {/* Unread Dot + Category Icon */}
      <div className="relative mt-0.5 flex shrink-0 items-center">
        <span
          aria-label={notification.isRead ? 'Read' : 'Unread'}
          title={notification.isRead ? 'Read' : 'Unread'}
          className={`mr-3 h-2.5 w-2.5 rounded-full ${
            !notification.isRead
              ? notification.isCritical
                ? 'bg-rose-600'
                : 'bg-indigo-600'
              : 'bg-slate-200'
          }`}
        />
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-lg ${
            notification.isCritical
              ? 'bg-rose-50 text-rose-600'
              : !notification.isRead
                ? 'bg-indigo-100 text-indigo-600'
                : 'bg-slate-100 text-slate-600'
          }`}
        >
          <CategoryIcon className="h-4 w-4" />
        </div>
      </div>

      {/* Main Content */}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              className={`text-sm font-semibold ${
                !notification.isRead ? 'text-slate-900' : 'text-slate-800'
              }`}
            >
              {notification.title}
            </h3>
            {notification.isCritical ? (
              <StatusBadge status="Critical" tone="rose" />
            ) : (
              <StatusBadge status="Standard" tone="slate" />
            )}
            <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              {categoryMeta.label}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <span className="font-medium text-slate-700">{relativeTime}</span>
            <span aria-hidden="true">·</span>
            <span>{exactTime}</span>
          </div>
        </div>

        <p className="mt-1.5 text-sm text-slate-600">{notification.message}</p>

        <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400">
          <span>
            {notification.isRead ? 'Read' : 'Unread — click to mark as read'}
          </span>
          {notification.linkUrl && (
            <span className="inline-flex items-center gap-1 font-medium text-indigo-600 group-hover:text-indigo-700">
              Open destination
              <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
