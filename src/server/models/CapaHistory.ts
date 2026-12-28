import mongoose, { Document, Model, Schema, Types } from "mongoose";
import { applyAppendOnlyHooks } from "./appendOnly";

export interface ICapaHistory {
  workspaceId: Types.ObjectId;
  capaId?: Types.ObjectId | null;
  issueId?: Types.ObjectId | null;
  eventType: string;
  previousValue?: unknown;
  newValue?: unknown;
  performedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICapaHistoryDocument extends ICapaHistory, Document {
  _id: Types.ObjectId;
}

const CapaHistorySchema = new Schema<ICapaHistoryDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    capaId: {
      type: Schema.Types.ObjectId,
      ref: "Capa",
      default: null,
      index: true,
    },
    issueId: {
      type: Schema.Types.ObjectId,
      ref: "SupportIssue",
      default: null,
      index: true,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
    },
    previousValue: {
      type: Schema.Types.Mixed,
      default: null,
    },
    newValue: {
      type: Schema.Types.Mixed,
      default: null,
    },
    performedBy: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
  },
  {
    collection: "capa_histories",
    timestamps: true,
  }
);

CapaHistorySchema.index({ workspaceId: 1, capaId: 1, createdAt: -1 });
CapaHistorySchema.index({ workspaceId: 1, issueId: 1, createdAt: -1 });
applyAppendOnlyHooks(CapaHistorySchema);

export const CapaHistory: Model<ICapaHistoryDocument> =
  (mongoose.models.CapaHistory as Model<ICapaHistoryDocument> | undefined) ??
  mongoose.model<ICapaHistoryDocument>("CapaHistory", CapaHistorySchema);
