import mongoose, { Document, Model, Schema, Types } from "mongoose";

export interface ISecurityAuditLog {
  workspaceId: Types.ObjectId;
  actorId: Types.ObjectId;
  action: string;
  targetCollection: string;
  targetId?: Types.ObjectId | null;
  previousValue?: unknown;
  newValue?: unknown;
  createdAt: Date;
  updatedAt: Date;
}

export interface ISecurityAuditLogDocument extends ISecurityAuditLog, Document {
  _id: Types.ObjectId;
}

const SecurityAuditLogSchema = new Schema<ISecurityAuditLogDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      index: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
    },
    targetCollection: {
      type: String,
      required: true,
      trim: true,
    },
    targetId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    previousValue: {
      type: Schema.Types.Mixed,
      default: null,
    },
    newValue: {
      type: Schema.Types.Mixed,
      default: null,
    },
  },
  {
    collection: "security_audit_logs",
    timestamps: true,
  }
);

SecurityAuditLogSchema.index({ workspaceId: 1, createdAt: -1 });

// Enforce append-only semantics at the Mongoose middleware level
const blockMutation = function (this: unknown): never {
  throw new Error("SecurityAuditLog is append-only and cannot be modified or deleted");
};

SecurityAuditLogSchema.pre(
  ["updateOne", "updateMany", "findOneAndUpdate", "deleteOne", "deleteMany", "findOneAndDelete"],
  blockMutation
);

export const SecurityAuditLog: Model<ISecurityAuditLogDocument> =
  (mongoose.models.SecurityAuditLog as Model<ISecurityAuditLogDocument> | undefined) ??
  mongoose.model<ISecurityAuditLogDocument>("SecurityAuditLog", SecurityAuditLogSchema);
