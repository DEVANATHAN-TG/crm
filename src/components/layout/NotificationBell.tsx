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
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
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
        className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
        aria-label="Notifications"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-96 rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Notifications
              </h3>
              <p className="text-[11px] text-slate-500">
                180-day active alerts
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {userNotifications.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-500">
                No active notifications.
              </div>
            ) : (
              userNotifications.map((item) => (
                <div
                  key={item.id}
                  onClick={() => markAsRead(item.id, item.linkUrl)}
                  className={`cursor-pointer px-4 py-3 transition-colors hover:bg-slate-50 ${
                    !item.isRead ? 'bg-indigo-50/40' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900">
                      {item.isCritical && (
                        <AlertTriangle className="mr-1 inline h-3.5 w-3.5 text-amber-500" />
                      )}
                      {item.title}
                    </p>
                    <span className="shrink-0 text-[10px] text-slate-400">
                      {formatRelativeTime(
                        item.createdAt,
                        workspace.timeZone,
                        now
                      )}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{item.message}</p>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-slate-100 px-4 py-2.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                router.push('/notifications');
              }}
              className="flex w-full items-center justify-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              View All Notifications
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
