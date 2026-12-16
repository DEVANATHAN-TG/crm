'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, AlertTriangle, ArrowRight } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectCurrentUser } from '@/store/rbac';
import {
  isNotificationActive,
  isNotificationAllowedByPreferences,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/store/slices/notificationSlice';
import { formatRelativeTime } from '@/lib/formatters';

export function NotificationBell() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const notifications = useAppSelector((s) => s.notifications.notifications);

  const [now, setNow] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(rafId);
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

  const userNotifications = notifications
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
  const unreadCount = userNotifications.filter((n) => !n.isRead).length;

  const markAsRead = (id: string, linkUrl?: string) => {
    dispatch(markNotificationRead({ id }));
    setOpen(false);
    if (linkUrl) {
      router.push(linkUrl);
    }
  };

  const markAllRead = () => {
    dispatch(markAllNotificationsRead({ recipientEmployeeId: currentUser.id }));
  };

  return (
    <div className="relative" ref={bellRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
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
            className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--accent)] ring-2 ring-[var(--surface)]"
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
                {unreadCount > 0
                  ? `${unreadCount} unread`
                  : 'All caught up'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-1 text-xs font-medium text-[var(--accent-text)] transition-colors duration-[var(--duration-fast)] hover:bg-[var(--accent-tint)]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-[var(--border)] overflow-y-auto">
            {userNotifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                No notifications right now.
              </div>
            ) : (
              userNotifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => markAsRead(item.id, item.linkUrl)}
                  className="flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-subtle)]"
                >
                  <span
                    aria-hidden="true"
                    className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                      !item.isRead
                        ? 'bg-[var(--accent)]'
                        : 'bg-transparent'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        {item.isCritical && (
                          <AlertTriangle className="mr-1 inline h-3.5 w-3.5 text-[var(--status-proposal)]" />
                        )}
                        {item.title}
                      </p>
                      <span className="shrink-0 tabular-nums text-[11px] text-[var(--text-muted)]">
                        {formatRelativeTime(
                          item.createdAt,
                          workspace.timeZone,
                          now
                        )}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {item.message}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="border-t border-[var(--border)] px-4 py-2.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                router.push('/notifications');
              }}
              className="flex w-full items-center justify-center gap-1 rounded-[var(--radius-sm)] py-1 text-xs font-medium text-[var(--accent-text)] transition-colors duration-[var(--duration-fast)] hover:bg-[var(--accent-tint)]"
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
