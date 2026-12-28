'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, AlertTriangle, ArrowRight } from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import {
  BackendNotificationDto,
  normalizeNotificationId,
  notificationsApi,
} from '@/lib/api/notifications';
import { formatRelativeTime } from '@/lib/formatters';
import { isClientLoggingOut } from '@/lib/api/client';
import { registerNotificationPollingStopper } from '@/lib/auth/logout';

export function NotificationBell() {
  const router = useRouter();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);

  const [now, setNow] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<BackendNotificationDto[]>([]);
  const [loading, setLoading] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(rafId);
  }, []);

  const fetchUnreadCount = useCallback(
    (signal?: AbortSignal) => {
      if (!isAuthenticated || isClientLoggingOut()) return;
      notificationsApi
        .getUnreadCount(signal)
        .then((res) => {
          if (!signal?.aborted) {
            setUnreadCount(res.unreadCount ?? 0);
          }
        })
        .catch(() => {
          // Silently ignore polling errors
        });
    },
    [isAuthenticated]
  );

  // Poll unread count every 60s and refetch on window focus
  useEffect(() => {
    if (!isAuthenticated || isClientLoggingOut()) return;
    const controller = new AbortController();
    fetchUnreadCount(controller.signal);
    const interval = window.setInterval(
      () => fetchUnreadCount(controller.signal),
      60_000
    );
    const onFocus = () => fetchUnreadCount(controller.signal);
    window.addEventListener('focus', onFocus);

    const stopPolling = () => {
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
    const unregister = registerNotificationPollingStopper(stopPolling);

    return () => {
      unregister();
      stopPolling();
    };
  }, [isAuthenticated, fetchUnreadCount]);

  // Fetch latest 10 when dropdown opens
  const loadLatest = useCallback(() => {
    setLoading(true);
    notificationsApi
      .listNotifications({ page: 1, limit: 10 })
      .then((res) => {
        setItems(res.items);
        if (typeof res.meta.unreadCount === 'number') {
          setUnreadCount(res.meta.unreadCount);
        }
      })
      .catch(() => {
        setItems([]);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleToggleOpen = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      loadLatest();
    }
  };

  const handleItemClick = async (notif: BackendNotificationDto) => {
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
      } catch {
        fetchUnreadCount();
      }
    }
    setOpen(false);
    if (notif.linkUrl) {
      router.push(notif.linkUrl);
    }
  };

  const handleMarkAllRead = async () => {
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    try {
      await notificationsApi.markAllRead();
    } catch {
      fetchUnreadCount();
      loadLatest();
    }
  };

  return (
    <div className="relative" ref={bellRef}>
      <button
        type="button"
        onClick={handleToggleOpen}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : 'Notifications'
        }
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-[var(--accent)] ring-2 ring-[var(--surface)]"
          />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-popover)] sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Notifications
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-1 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent-subtle)] cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-[var(--border)]">
            {loading ? (
              <div className="space-y-2 p-4">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-12 animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-subtle)]"
                  />
                ))}
              </div>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                No notifications yet.
              </p>
            ) : (
              items.map((notif) => {
                const id = normalizeNotificationId(notif);
                const isCritical = notif.severity === 'Critical';
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => void handleItemClick(notif)}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-subtle)] cursor-pointer ${
                      notif.isRead ? 'opacity-75' : 'bg-[var(--accent-subtle)]/20'
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                        isCritical
                          ? 'bg-[var(--status-lost)]/10 text-[var(--status-lost)]'
                          : 'bg-[var(--accent-subtle)] text-[var(--accent)]'
                      }`}
                    >
                      {isCritical ? (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      ) : (
                        <Bell className="h-3.5 w-3.5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[12px] font-semibold text-[var(--text-primary)] line-clamp-1">
                          {notif.title}
                        </p>
                        {!notif.isRead && (
                          <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" />
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)] line-clamp-2">
                        {notif.message}
                      </p>
                      <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                        {formatRelativeTime(
                          notif.createdAt,
                          workspace.timeZone,
                          now
                        )}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="border-t border-[var(--border)] bg-[var(--surface-subtle)]/50 px-4 py-2.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                router.push('/notifications');
              }}
              className="flex w-full items-center justify-center gap-1.5 text-[12px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              View all notifications
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
