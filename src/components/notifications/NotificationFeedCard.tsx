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
import { StatusDot } from '@/components/ui';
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
  CapaUpdate: { label: 'CR & CAPA', icon: AlertTriangle },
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
      className="group flex w-full items-start gap-3.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] cursor-pointer"
    >
      {/* Unread Accent Dot + Category Icon */}
      <div className="mt-0.5 flex shrink-0 items-center gap-2.5">
        <span
          aria-label={notification.isRead ? 'Read' : 'Unread'}
          title={notification.isRead ? 'Read' : 'Unread'}
          className="h-2 w-2 shrink-0 rounded-full"
          style={{
            backgroundColor: !notification.isRead
              ? notification.isCritical
                ? 'var(--status-lost)'
                : 'var(--accent)'
              : 'transparent',
          }}
        />
        <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]">
          <CategoryIcon className="h-4 w-4" />
        </div>
      </div>

      {/* Main Content */}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3
              className={`text-sm ${
                !notification.isRead
                  ? 'font-semibold text-[var(--text-primary)]'
                  : 'font-medium text-[var(--text-primary)]'
              }`}
            >
              {notification.title}
            </h3>
            {notification.isCritical && (
              <StatusDot status="Critical" tone="lost" />
            )}
            <span className="text-xs text-[var(--text-muted)]">
              {categoryMeta.label}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] tabular-nums">
            <span className="font-medium text-[var(--text-secondary)]">
              {relativeTime}
            </span>
            <span aria-hidden="true">·</span>
            <span>{exactTime}</span>
          </div>
        </div>

        <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
          {notification.message}
        </p>

        <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>
            {notification.isRead ? 'Read' : 'Unread — click to mark as read'}
          </span>
          {notification.linkUrl && (
            <span className="inline-flex items-center gap-1 font-medium text-[var(--accent)] group-hover:underline">
              Open destination
              <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
