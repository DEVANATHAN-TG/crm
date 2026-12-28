import { ClientSession, Types } from "mongoose";
import {
  AuthAccount,
  Employee,
  INotificationDocument,
  INotificationPreferences,
  Notification,
  NotificationSeverity,
  NotificationType,
} from "@/server/models";

export interface CreateNotificationInput {
  workspaceId: string | Types.ObjectId;
  recipientEmployeeId: string | Types.ObjectId;
  notificationType: NotificationType;
  severity?: NotificationSeverity;
  title: string;
  message: string;
  linkUrl?: string | null;
  deduplicationKey?: string;
}

const PREFERENCE_KEY_MAP: Record<NotificationType, keyof INotificationPreferences> = {
  LeadAlert: "leadAlerts",
  TaskReminder: "taskReminders",
  DealUpdate: "dealUpdates",
  CapaUpdate: "capaAlerts",
  SystemAnnouncement: "systemAnnouncements",
};

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === 11000
  );
}

export async function createNotification(
  input: CreateNotificationInput,
  session?: ClientSession
): Promise<INotificationDocument | null> {
  const severity: NotificationSeverity = input.severity ?? "Standard";

  const [employee, authAccount] = await Promise.all([
    Employee.findOne({
      _id: input.recipientEmployeeId,
      workspaceId: input.workspaceId,
      isArchived: false,
    })
      .session(session ?? null)
      .lean(),
    AuthAccount.findOne({
      employeeId: input.recipientEmployeeId,
      workspaceId: input.workspaceId,
      accountStatus: "Active",
    })
      .session(session ?? null)
      .lean(),
  ]);

  if (!employee || !authAccount) {
    return null;
  }

  if (severity !== "Critical") {
    const prefKey = PREFERENCE_KEY_MAP[input.notificationType];
    if (employee.notificationPreferences && employee.notificationPreferences[prefKey] === false) {
      return null;
    }
  }

  try {
    const [created] = await Notification.create(
      [
        {
          workspaceId: input.workspaceId,
          recipientEmployeeId: input.recipientEmployeeId,
          notificationType: input.notificationType,
          severity,
          title: input.title,
          message: input.message,
          linkUrl: input.linkUrl ?? null,
          deduplicationKey: input.deduplicationKey,
        },
      ],
      session ? { session, ordered: true } : undefined
    );
    return created;
  } catch (error: unknown) {
    if (input.deduplicationKey && isDuplicateKeyError(error)) {
      return null;
    }
    throw error;
  }
}
