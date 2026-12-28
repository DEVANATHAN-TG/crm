import mongoose, { Document, Model, Schema, Types } from "mongoose";

export type NotificationType =
  | "LeadAlert"
  | "TaskReminder"
  | "DealUpdate"
  | "CapaUpdate"
  | "SystemAnnouncement";

export type NotificationSeverity = "Standard" | "Critical";

export interface INotification {
  workspaceId: Types.ObjectId;
  recipientEmployeeId: Types.ObjectId;
  notificationType: NotificationType;
  severity: NotificationSeverity;
  title: string;
  message: string;
  linkUrl?: string | null;
  isRead: boolean;
  readAt?: Date | null;
  deduplicationKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface INotificationDocument extends INotification, Document {
  _id: Types.ObjectId;
}

const NotificationSchema = new Schema<INotificationDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    recipientEmployeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      index: true,
    },
    notificationType: {
      type: String,
      enum: ["LeadAlert", "TaskReminder", "DealUpdate", "CapaUpdate", "SystemAnnouncement"],
      required: true,
    },
    severity: {
      type: String,
      enum: ["Standard", "Critical"],
      default: "Standard",
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    linkUrl: {
      type: String,
      trim: true,
      default: null,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    readAt: {
      type: Date,
      default: null,
    },
    deduplicationKey: {
      type: String,
      trim: true,
    },
  },
  {
    collection: "notifications",
    timestamps: true,
  }
);

NotificationSchema.index(
  { workspaceId: 1, deduplicationKey: 1 },
  {
    unique: true,
    partialFilterExpression: { deduplicationKey: { $type: "string" } },
  }
);

// TTL index: expire notifications after 180 days
NotificationSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 180 * 24 * 60 * 60 }
);

export const Notification: Model<INotificationDocument> =
  (mongoose.models.Notification as Model<INotificationDocument> | undefined) ??
  mongoose.model<INotificationDocument>("Notification", NotificationSchema);
