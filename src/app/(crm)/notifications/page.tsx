'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BellOff,
  CheckCheck,
  Lock,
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

  // Scope strictly to the currently signed-in employee, 180-day TTL window & user preferences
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
        <div className="rounded-xl border border-rose-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-semibold text-slate-900">
            Access Restricted
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Your current role does not have{' '}
            <span className="font-medium text-slate-800">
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
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Notifications Center
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {counts.total} active alerts (180-day TTL) ·{' '}
            <span className="font-medium text-indigo-600">
              {counts.unread} unread
            </span>{' '}
            ·{' '}
            <span
              className={
                counts.critical > 0 ? 'font-medium text-rose-600' : ''
              }
            >
              {counts.critical} critical
            </span>{' '}
            ({workspace.timeZone})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={() => setShowPreferences((prev) => !prev)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
              showPreferences
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Preferences
          </button>

          <button
            type="button"
            onClick={() =>
              dispatch(
                markAllNotificationsRead({
                  recipientEmployeeId: currentUser.id,
                  readAt: new Date().toISOString(),
                })
              )
            }
            disabled={counts.unread === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
          >
            <CheckCheck className="h-4 w-4" />
            Mark All as Read
          </button>
        </div>
      </div>

      {/* Notification Preferences Panel (Optional toggles; critical alerts always ON) */}
      {showPreferences && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Notification Preferences
              </h2>
              <p className="text-xs text-slate-500">
                Choose which standard alerts appear in your bell &amp; feed.
              </p>
            </div>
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
                  className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-100/70"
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
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          {/* Status Filter */}
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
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
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  statusFilter === opt.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Severity Filter */}
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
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
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  severityFilter === opt.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search & Clear */}
        <div className="flex flex-1 flex-wrap items-center gap-2 lg:max-w-md lg:justify-end">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search title or message..."
              aria-label="Search notifications"
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <button
            type="button"
            onClick={handleClearFilters}
            disabled={!hasActiveFilters}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear Filters
          </button>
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
          action={
            hasActiveFilters ? (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear Filters
              </button>
            ) : undefined
          }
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
          <div className="overflow-hidden rounded-xl border border-slate-200">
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
