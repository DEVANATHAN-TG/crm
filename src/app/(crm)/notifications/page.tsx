'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BellOff,
  CheckCheck,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import { ApiError } from '@/lib/api/client';
import {
  BackendNotificationDto,
  normalizeNotificationId,
  notificationsApi,
} from '@/lib/api/notifications';
import { formatDateTime, formatRelativeTime } from '@/lib/formatters';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, StatusDot, useToast } from '@/components/ui';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';

type StatusFilter = 'all' | 'unread' | 'read';
type SeverityFilter = 'all' | 'Critical' | 'Standard';

export default function NotificationsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);

  const canViewNotifications = hasAction(permissions, 'Notifications', 'View');

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [items, setItems] = useState<BackendNotificationDto[]>([]);
  const [total, setTotal] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!canViewNotifications) return;
    let active = true;

    notificationsApi
      .listNotifications({
        page,
        limit: pageSize,
        status: statusFilter,
        severity: severityFilter,
      })
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setTotal(res.meta.total);
        if (typeof res.meta.unreadCount === 'number') {
          setUnreadCount(res.meta.unreadCount);
        }
        setError(null);
        setIsForbidden(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 403) {
          setIsForbidden(true);
        } else if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError('Failed to load notifications.');
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [canViewNotifications, page, pageSize, statusFilter, severityFilter, reloadTick]);

  const reload = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

  const handleMarkRead = async (notif: BackendNotificationDto) => {
    const id = normalizeNotificationId(notif);
    if (!notif.isRead && id) {
      setItems((prev) =>
        prev.map((n) =>
          normalizeNotificationId(n) === id ? { ...n, isRead: true } : n
        )
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      try {
        await notificationsApi.markRead(id);
      } catch (err) {
        reload();
        toast({
          variant: 'error',
          title: 'Could not mark read',
          description:
            err instanceof ApiError ? err.message : 'Please try again.',
        });
      }
    }
    if (notif.linkUrl) {
      router.push(notif.linkUrl);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await notificationsApi.markAllRead();
      toast({
        variant: 'success',
        title: 'All notifications marked read',
        description:
          res.updatedCount > 0
            ? `${res.updatedCount} notification(s) updated.`
            : undefined,
      });
      reload();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Action failed',
        description:
          err instanceof ApiError
            ? err.message
            : 'Failed to mark notifications read.',
      });
    }
  };

  if (!canViewNotifications || isForbidden) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-lost)]/10 text-[var(--status-lost)]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          Access Restricted
        </h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          You do not have permission to view Notifications.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        subtitle={
          unreadCount > 0
            ? `${unreadCount} unread notification(s) within the last 180 days.`
            : 'You are all caught up.'
        }
        secondarySlot={
          <Button
            variant="secondary"
            size="sm"
            onClick={reload}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
        }
        actionLabel={unreadCount > 0 ? 'Mark all read' : undefined}
        actionIcon={
          unreadCount > 0 ? <CheckCheck className="h-3.5 w-3.5" /> : undefined
        }
        onAction={unreadCount > 0 ? () => void handleMarkAllRead() : undefined}
      />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-3">
        <div className="flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
          {(['all', 'unread', 'read'] as StatusFilter[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setStatusFilter(s);
                setPage(1);
                setIsLoading(true);
              }}
              className={`rounded-[var(--radius-sm)] px-3 py-1 text-[12px] font-medium capitalize transition-colors cursor-pointer ${
                statusFilter === s
                  ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <select
          id="notifications-severity-filter"
          name="severityFilter"
          aria-label="Filter by severity"
          value={severityFilter}
          onChange={(e) => {
            setSeverityFilter(e.target.value as SeverityFilter);
            setPage(1);
            setIsLoading(true);
          }}
          className="h-9 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
        >
          <option value="all">All Severities</option>
          <option value="Critical">Critical</option>
          <option value="Standard">Standard</option>
        </select>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-[13px] text-[var(--status-lost)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-20 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)]"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={BellOff}
          title="No notifications"
          description="No notifications match your current filters."
        />
      ) : (
        <div className="space-y-3">
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
            {items.map((notif) => {
              const id = normalizeNotificationId(notif);
              const isCritical = notif.severity === 'Critical';
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => void handleMarkRead(notif)}
                  className={`flex w-full items-start gap-3.5 px-5 py-4 text-left transition-colors hover:bg-[var(--surface-subtle)] cursor-pointer ${
                    notif.isRead ? 'opacity-80' : 'bg-[var(--accent-subtle)]/20'
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                      isCritical
                        ? 'bg-[var(--status-lost)]/10 text-[var(--status-lost)]'
                        : 'bg-[var(--accent-subtle)] text-[var(--accent)]'
                    }`}
                  >
                    {isCritical ? (
                      <AlertTriangle className="h-4 w-4" />
                    ) : (
                      <Bell className="h-4 w-4" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                          {notif.title}
                        </p>
                        {isCritical && (
                          <StatusDot status="Critical" tone="lost" />
                        )}
                        {!notif.isRead && (
                          <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
                        )}
                      </div>
                      <span
                        title={formatDateTime(
                          notif.createdAt,
                          workspace.timeZone
                        )}
                        className="text-[11px] text-[var(--text-muted)]"
                      >
                        {formatRelativeTime(
                          notif.createdAt,
                          workspace.timeZone,
                          now
                        )}
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
                      {notif.message}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <Pagination
            page={page}
            pageSize={pageSize}
            totalItems={total}
            onPageChange={(p) => {
              setPage(p);
              setIsLoading(true);
            }}
            onPageSizeChange={(limit) => {
              setPageSize(limit);
              setPage(1);
              setIsLoading(true);
            }}
          />
        </div>
      )}
    </div>
  );
}
