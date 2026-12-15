import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { NotificationItem, NotificationPreferences } from '@/types/crm';
import { MOCK_NOTIFICATIONS } from '@/lib/mock-data/activity';

export const NOTIFICATION_RETENTION_MS = 180 * 24 * 60 * 60 * 1000;

export function isNotificationActive(
  item: NotificationItem,
  nowMs: number | null
): boolean {
  if (nowMs === null) return true;
  const createdMs = Date.parse(item.createdAt);
  if (Number.isNaN(createdMs)) return true;
  return nowMs - createdMs <= NOTIFICATION_RETENTION_MS;
}

export function isNotificationAllowedByPreferences(
  item: NotificationItem,
  prefs?: NotificationPreferences
): boolean {
  if (
    item.isCritical ||
    item.category === 'SecurityAlert' ||
    item.category === 'PermissionChanged' ||
    item.category === 'AccountChanged'
  ) {
    return true;
  }
  if (!prefs) return true;
  switch (item.category) {
    case 'LeadAlert':
      return prefs.leadAlerts;
    case 'TaskReminder':
      return prefs.taskReminders;
    case 'DealUpdate':
      return prefs.dealUpdates;
    case 'SystemAnnouncement':
      return prefs.systemAnnouncements;
    default:
      return true;
  }
}

const EXTRA_EMPLOYEE_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif_101',
    recipientEmployeeId: 'emp_002',
    category: 'LeadAlert',
    isCritical: false,
    title: 'Lead Assigned: Meridian Logistics',
    message:
      'New inbound inquiry for Managed Cloud Backup & DR assigned to you.',
    linkUrl: '/leads',
    isRead: false,
    createdAt: '2026-12-09T08:45:00Z',
  },
  {
    id: 'notif_102',
    recipientEmployeeId: 'emp_002',
    category: 'TaskReminder',
    isCritical: false,
    title: 'Follow-up Due: Apex Retail ERP',
    message: 'Send revised POS offline sync timeline before 5:00 PM IST.',
    linkUrl: '/tasks',
    isRead: false,
    createdAt: '2026-12-09T07:30:00Z',
  },
  {
    id: 'notif_103',
    recipientEmployeeId: 'emp_002',
    category: 'DealUpdate',
    isCritical: false,
    title: 'Pre-Sales Review Completed',
    message: 'Cloud Solutions Architect signed off on Apex Retail ERP scope.',
    linkUrl: '/deals/deal_002',
    isRead: true,
    readAt: '2026-12-08T16:10:00Z',
    createdAt: '2026-12-08T15:15:00Z',
  },
  {
    id: 'notif_201',
    recipientEmployeeId: 'emp_003',
    category: 'DealUpdate',
    isCritical: false,
    title: 'Team Deal Escalated for Approval',
    message:
      'Arun Kumar moved Apex Retail ERP & POS Rollout to Legal & Security Review.',
    linkUrl: '/deals/deal_002',
    isRead: false,
    createdAt: '2026-12-09T09:05:00Z',
  },
  {
    id: 'notif_202',
    recipientEmployeeId: 'emp_003',
    category: 'TaskReminder',
    isCritical: false,
    title: 'Weekly Pipeline Review Due',
    message: 'Review Q4 enterprise forecast with Arun Kumar and Vikram Rao.',
    linkUrl: '/tasks',
    isRead: false,
    createdAt: '2026-12-09T08:00:00Z',
  },
  {
    id: 'notif_203',
    recipientEmployeeId: 'emp_003',
    category: 'PermissionChanged',
    isCritical: true,
    title: 'Authority Granted: Reporting Hierarchy',
    message:
      'Workspace Admin granted Manage Reporting Hierarchy authority to your account.',
    linkUrl: '/settings?tab=permissions',
    isRead: true,
    readAt: '2026-12-07T09:25:00Z',
    createdAt: '2026-12-07T09:15:00Z',
  },
  {
    id: 'notif_301',
    recipientEmployeeId: 'emp_004',
    category: 'LeadAlert',
    isCritical: false,
    title: 'New Inside Sales Lead Assigned',
    message:
      'Follow up with BlueWave FinTech on Endpoint Security Suite inquiry.',
    linkUrl: '/leads',
    isRead: false,
    createdAt: '2026-12-09T09:10:00Z',
  },
  {
    id: 'notif_302',
    recipientEmployeeId: 'emp_004',
    category: 'TaskReminder',
    isCritical: false,
    title: 'Discovery Call Notes Logged',
    message:
      'Your call summary for BlueWave FinTech was saved to CRM interactions.',
    linkUrl: '/tasks',
    isRead: true,
    readAt: '2026-12-08T14:00:00Z',
    createdAt: '2026-12-08T13:45:00Z',
  },
];

export interface NotificationState {
  notifications: NotificationItem[];
}

const initialState: NotificationState = {
  notifications: [...MOCK_NOTIFICATIONS, ...EXTRA_EMPLOYEE_NOTIFICATIONS],
};

const notificationSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    markNotificationRead(
      state,
      action: PayloadAction<{ id: string; readAt?: string } | string>
    ) {
      const id =
        typeof action.payload === 'string' ? action.payload : action.payload.id;
      const readAt =
        typeof action.payload === 'string'
          ? new Date().toISOString()
          : action.payload.readAt ?? new Date().toISOString();

      const item = state.notifications.find((n) => n.id === id);
      if (item && !item.isRead) {
        item.isRead = true;
        item.readAt = readAt;
      }
    },
    markAllNotificationsRead(
      state,
      action: PayloadAction<{ recipientEmployeeId: string; readAt?: string } | string>
    ) {
      const recipientEmployeeId =
        typeof action.payload === 'string'
          ? action.payload
          : action.payload.recipientEmployeeId;
      const readAt =
        typeof action.payload === 'string'
          ? new Date().toISOString()
          : action.payload.readAt ?? new Date().toISOString();

      for (const item of state.notifications) {
        if (item.recipientEmployeeId === recipientEmployeeId && !item.isRead) {
          item.isRead = true;
          item.readAt = readAt;
        }
      }
    },
    addNotification(state, action: PayloadAction<NotificationItem>) {
      state.notifications.unshift(action.payload);
    },
  },
});

export const { markNotificationRead, markAllNotificationsRead, addNotification } =
  notificationSlice.actions;

export default notificationSlice.reducer;
