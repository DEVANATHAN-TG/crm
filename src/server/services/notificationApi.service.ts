import { Types } from "mongoose";
import { AuthContext } from "@/server/auth/withAuth";
import {
  INotificationDocument,
  Notification,
  NotificationSeverity,
} from "@/server/models";
import { requireAction } from "@/server/rbac";
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/server/utils/errors";
import { PaginationParams } from "@/server/utils/pagination";

const WINDOW_DAYS = 180;

function getWindowStart(): Date {
  return new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000);
}

export async function listNotifications(
  ctx: AuthContext,
  pagination: PaginationParams,
  filters: {
    status?: "all" | "unread" | "read";
    severity?: "all" | NotificationSeverity;
  }
): Promise<{
  items: INotificationDocument[];
  total: number;
  unreadCount: number;
}> {
  requireAction(ctx, "Notifications", "View");

  const windowStart = getWindowStart();
  const baseQuery: Record<string, unknown> = {
    workspaceId: ctx.workspaceId,
    recipientEmployeeId: ctx.employeeId,
    createdAt: { $gte: windowStart },
  };

  const query: Record<string, unknown> = { ...baseQuery };
  if (filters.status === "unread") query.isRead = false;
  else if (filters.status === "read") query.isRead = true;

  if (filters.severity && filters.severity !== "all") {
    query.severity = filters.severity;
  }

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(query)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit),
    Notification.countDocuments(query),
    Notification.countDocuments({ ...baseQuery, isRead: false }),
  ]);

  return { items, total, unreadCount };
}

export async function getUnreadNotificationCount(
  ctx: AuthContext
): Promise<{ unreadCount: number }> {
  requireAction(ctx, "Notifications", "View");

  const unreadCount = await Notification.countDocuments({
    workspaceId: ctx.workspaceId,
    recipientEmployeeId: ctx.employeeId,
    isRead: false,
    createdAt: { $gte: getWindowStart() },
  });

  return { unreadCount };
}

export async function markNotificationRead(
  ctx: AuthContext,
  notificationId: string
): Promise<INotificationDocument> {
  requireAction(ctx, "Notifications", "View");

  if (!Types.ObjectId.isValid(notificationId)) {
    throw new ValidationError("Invalid notificationId");
  }

  const notification = await Notification.findOne({
    _id: notificationId,
    workspaceId: ctx.workspaceId,
  });

  if (!notification) {
    throw new NotFoundError("Notification not found");
  }

  if (notification.recipientEmployeeId.toString() !== ctx.employeeId) {
    throw new ForbiddenError("You do not have permission to access this notification");
  }

  if (!notification.isRead) {
    notification.isRead = true;
    notification.readAt = new Date();
    await notification.save();
  }

  return notification;
}

export async function markAllNotificationsRead(
  ctx: AuthContext
): Promise<{ updatedCount: number }> {
  requireAction(ctx, "Notifications", "View");

  const result = await Notification.updateMany(
    {
      workspaceId: ctx.workspaceId,
      recipientEmployeeId: ctx.employeeId,
      isRead: false,
    },
    {
      $set: {
        isRead: true,
        readAt: new Date(),
      },
    }
  );

  return { updatedCount: result.modifiedCount };
}
