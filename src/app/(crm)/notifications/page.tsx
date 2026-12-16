'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BellOff,
  CheckCheck,
  RotateCcw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import { NotificationItem, NotificationPreferences } from '@/types/crm';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import {
  isNotificationActive,
  isNotificationAllowedByPreferences,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/store/slices/notificationSlice';
import { updateNotificationPreferences } from '@/store/slices/employeeSlice';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Input } from '@/components/ui';
import { NotificationFeedCard } from '@/components/notifications/NotificationFeedCard';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';

type StatusFilter = 'all' | 'unread' | 'read';
type SeverityFilter = 'all' | 'critical' | 'standard';

export default function NotificationsPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();

  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const notifications = useAppSelector((s) => s.notifications.notifications);

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showPreferences, setShowPreferences] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const canViewNotifications = hasAction(permissions, 'Notifications', 'View');

  const userNotifications = useMemo(() => {
    return notifications
      .filter(
        (n) =>
          n.recipientEmployeeId === currentUser.id &&
          isNotificationActive(n, now) &&
          isNotificationAllowedByPreferences(
            n,
            currentUser.notificationPreferences
          )
      )
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }, [
    notifications,
    currentUser.id,
    currentUser.notificationPreferences,
    now,
  ]);

  const counts = useMemo(() => {
    const total = userNotifications.length;
    const unread = userNotifications.filter((n) => !n.isRead).length;
    const critical = userNotifications.filter((n) => n.isCritical).length;
    return { total, unread, critical };
  }, [userNotifications]);

  const filteredNotifications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return userNotifications.filter((notif) => {
      if (statusFilter === 'unread' && notif.isRead) return false;
      if (statusFilter === 'read' && !notif.isRead) return false;
      if (severityFilter === 'critical' && !notif.isCritical) return false;
      if (severityFilter === 'standard' && notif.isCritical) return false;
      if (
        q &&
        !notif.title.toLowerCase().includes(q) &&
        !notif.message.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [userNotifications, statusFilter, severityFilter, searchQuery]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredNotifications.length / pageSize)
  );
  const safePage = Math.min(page, totalPages);
  const paginatedNotifications = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredNotifications.slice(start, start + pageSize);
  }, [filteredNotifications, safePage, pageSize]);

  const hasActiveFilters =
    statusFilter !== 'all' ||
    severityFilter !== 'all' ||
    searchQuery.trim() !== '';

  const handleClearFilters = () => {
    setStatusFilter('all');
    setSeverityFilter('all');
    setSearchQuery('');
    setPage(1);
  };

  const handleSelectNotification = (notif: NotificationItem) => {
    if (!notif.isRead) {
      dispatch(
        markNotificationRead({
          id: notif.id,
          readAt: new Date().toISOString(),
        })
      );
    }
    if (notif.linkUrl) {
      router.push(notif.linkUrl);
    }
  };

  if (!canViewNotifications) {
    return (
      <div className="mx-auto max-w-2xl py-16">
        <div className="rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--surface)] p-8 text-center">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--status-lost)]/10 text-[var(--status-lost)]">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">
            Access Restricted
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Your current role does not have{' '}
            <span className="font-medium text-[var(--text-primary)]">
              Notifications: View
            </span>{' '}
            permission. Contact your workspace administrator to request access.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        subtitle={`${counts.total} active alerts · ${counts.unread} unread · ${counts.critical} critical (${workspace.timeZone})`}
        secondarySlot={
          <Button
            variant={showPreferences ? 'primary' : 'secondary'}
            size="md"
            icon={<SlidersHorizontal className="h-4 w-4" />}
            onClick={() => setShowPreferences((prev) => !prev)}
          >
            Preferences
          </Button>
        }
        primaryAction={
          <Button
            variant="primary"
            size="md"
            disabled={counts.unread === 0}
            icon={<CheckCheck className="h-4 w-4" />}
            onClick={() =>
              dispatch(
                markAllNotificationsRead({
                  recipientEmployeeId: currentUser.id,
                  readAt: new Date().toISOString(),
                })
              )
            }
          >
            Mark All as Read
          </Button>
        }
      />

      {/* Notification Preferences Panel */}
      {showPreferences && (
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Notification Preferences
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Choose which standard alerts appear in your bell &amp; feed.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                { key: 'leadAlerts', label: 'Lead Alerts' },
                { key: 'taskReminders', label: 'Task Reminders' },
                { key: 'dealUpdates', label: 'Deal Updates' },
                { key: 'systemAnnouncements', label: 'System Announcements' },
              ] as { key: keyof NotificationPreferences; label: string }[]
            ).map((pref) => {
              const enabled = currentUser.notificationPreferences[pref.key];
              return (
                <label
                  key={pref.key}
                  className="flex cursor-pointer items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                >
                  <span>{pref.label}</span>
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={() =>
                      dispatch(
                        updateNotificationPreferences({
                          employeeId: currentUser.id,
                          prefs: {
                            ...currentUser.notificationPreferences,
                            [pref.key]: !enabled,
                          },
                        })
                      )
                    }
                    className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent)]"
                  />
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Status Filter */}
          <div className="flex items-center gap-0.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'unread', label: 'Unread' },
                { key: 'read', label: 'Read' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setStatusFilter(opt.key);
                  setPage(1);
                }}
                className={`rounded-[4px] px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  statusFilter === opt.key
                    ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Severity Filter */}
          <div className="flex items-center gap-0.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
            {(
              [
                { key: 'all', label: 'All Severity' },
                { key: 'critical', label: 'Critical' },
                { key: 'standard', label: 'Standard' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setSeverityFilter(opt.key);
                  setPage(1);
                }}
                className={`rounded-[4px] px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  severityFilter === opt.key
                    ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search & Clear */}
        <div className="flex flex-1 flex-wrap items-center gap-2 lg:max-w-md lg:justify-end">
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search title or message..."
            aria-label="Search notifications"
            leftIcon={<Search className="h-4 w-4" />}
            wrapperClassName="min-w-[220px] flex-1"
          />

          {hasActiveFilters && (
            <Button
              variant="secondary"
              size="md"
              icon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={handleClearFilters}
            >
              Clear
            </Button>
          )}
        </div>
      </div>

      {/* Interactive Notification Feed */}
      {paginatedNotifications.length === 0 ? (
        <EmptyState
          icon={BellOff}
          title={
            hasActiveFilters
              ? 'No notifications match your filters'
              : 'Your inbox is empty'
          }
          description={
            hasActiveFilters
              ? 'Try clearing your search or adjusting the status and severity filters.'
              : 'New lead alerts, task reminders, and security notices will appear here.'
          }
          actionLabel={hasActiveFilters ? 'Clear Filters' : undefined}
          onAction={hasActiveFilters ? handleClearFilters : undefined}
          actionVariant="secondary"
        />
      ) : (
        <div className="space-y-3">
          {paginatedNotifications.map((notif) => (
            <NotificationFeedCard
              key={notif.id}
              notification={notif}
              timeZone={workspace.timeZone}
              now={now}
              onSelect={handleSelectNotification}
            />
          ))}
          <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
            <Pagination
              page={safePage}
              pageSize={pageSize}
              totalItems={filteredNotifications.length}
              onPageChange={setPage}
              onPageSizeChange={(next) => {
                setPageSize(next);
                setPage(1);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
