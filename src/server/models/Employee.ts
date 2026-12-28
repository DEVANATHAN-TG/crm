import mongoose, { Document, Model, Schema, Types } from "mongoose";

export interface INotificationPreferences {
  leadAlerts: boolean;
  taskReminders: boolean;
  dealUpdates: boolean;
  systemAnnouncements: boolean;
  capaAlerts: boolean;
}

export interface IEmployee {
  workspaceId: Types.ObjectId;
  fullName: string;
  email: string;
  phone?: string;
  department?: string;
  designation?: string;
  notificationPreferences: INotificationPreferences;
  isWorkspaceOwner: boolean;
  isArchived: boolean;
  archivedAt?: Date | null;
  archivedBy?: Types.ObjectId | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IEmployeeDocument extends IEmployee, Document {
  _id: Types.ObjectId;
}

const NotificationPreferencesSchema = new Schema<INotificationPreferences>(
  {
    leadAlerts: { type: Boolean, default: true },
    taskReminders: { type: Boolean, default: true },
    dealUpdates: { type: Boolean, default: true },
    systemAnnouncements: { type: Boolean, default: true },
    capaAlerts: { type: Boolean, default: true },
  },
  { _id: false }
);

const EmployeeSchema = new Schema<IEmployeeDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    department: {
      type: String,
      trim: true,
    },
    designation: {
      type: String,
      trim: true,
    },
    notificationPreferences: {
      type: NotificationPreferencesSchema,
      default: () => ({
        leadAlerts: true,
        taskReminders: true,
        dealUpdates: true,
        systemAnnouncements: true,
        capaAlerts: true,
      }),
    },
    isWorkspaceOwner: {
      type: Boolean,
      default: false,
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    archivedAt: {
      type: Date,
      default: null,
    },
    archivedBy: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
    },
    version: {
      type: Number,
      default: 0,
    },
  },
  {
    collection: "employees",
    timestamps: true,
  }
);

EmployeeSchema.index({ email: 1 }, { unique: true });
EmployeeSchema.index({ workspaceId: 1, email: 1 });

export const Employee: Model<IEmployeeDocument> =
  (mongoose.models.Employee as Model<IEmployeeDocument> | undefined) ??
  mongoose.model<IEmployeeDocument>("Employee", EmployeeSchema);
