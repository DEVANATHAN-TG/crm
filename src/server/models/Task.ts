import mongoose, { Document, Model, Schema, Types } from "mongoose";

export type TaskType = "Task" | "FollowUp";
export type TaskRelatedEntityType = "Lead" | "Company" | "Contact" | "Deal";
export type TaskPriority = "Low" | "Normal" | "High" | "Urgent";
export type TaskStatus = "Pending" | "InProgress" | "Completed" | "Cancelled";

export interface ITask {
  workspaceId: Types.ObjectId;
  taskTitle: string;
  taskType: TaskType;
  description?: string;
  relatedEntityType?: TaskRelatedEntityType | null;
  relatedEntityId?: Types.ObjectId | null;
  assignedEmployeeId: Types.ObjectId;
  createdBy: Types.ObjectId;
  dueAt?: Date | null;
  remindAt?: Date | null;
  priority: TaskPriority;
  status: TaskStatus;
  completedAt?: Date | null;
  lastReminderSentAt?: Date | null;
  isArchived: boolean;
  archivedAt?: Date | null;
  archivedBy?: Types.ObjectId | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ITaskDocument extends ITask, Document {
  _id: Types.ObjectId;
}

const TaskSchema = new Schema<ITaskDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    taskTitle: {
      type: String,
      required: true,
      trim: true,
    },
    taskType: {
      type: String,
      enum: ["Task", "FollowUp"],
      default: "Task",
    },
    description: {
      type: String,
      trim: true,
    },
    relatedEntityType: {
      type: String,
      enum: ["Lead", "Company", "Contact", "Deal"],
      default: null,
    },
    relatedEntityId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    assignedEmployeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      immutable: true,
    },
    dueAt: {
      type: Date,
      default: null,
      index: true,
    },
    remindAt: {
      type: Date,
      default: null,
    },
    priority: {
      type: String,
      enum: ["Low", "Normal", "High", "Urgent"],
      default: "Normal",
    },
    status: {
      type: String,
      enum: ["Pending", "InProgress", "Completed", "Cancelled"],
      default: "Pending",
    },
    completedAt: {
      type: Date,
      default: null,
    },
    lastReminderSentAt: {
      type: Date,
      default: null,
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
    collection: "tasks",
    timestamps: true,
  }
);

TaskSchema.index({ workspaceId: 1, relatedEntityType: 1, relatedEntityId: 1 });

export const Task: Model<ITaskDocument> =
  (mongoose.models.Task as Model<ITaskDocument> | undefined) ??
  mongoose.model<ITaskDocument>("Task", TaskSchema);
