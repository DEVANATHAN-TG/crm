import mongoose, { Document, Model, Schema, Types } from "mongoose";
import { applyAppendOnlyHooks } from "./appendOnly";

export interface ILeadHistory {
  workspaceId: Types.ObjectId;
  leadId: Types.ObjectId;
  actionType: string;
  previousValue?: unknown;
  newValue?: unknown;
  performedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface ILeadHistoryDocument extends ILeadHistory, Document {
  _id: Types.ObjectId;
}

const LeadHistorySchema = new Schema<ILeadHistoryDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    leadId: {
      type: Schema.Types.ObjectId,
      ref: "Lead",
      required: true,
      index: true,
    },
    actionType: {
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
    collection: "lead_histories",
    timestamps: true,
  }
);

LeadHistorySchema.index({ workspaceId: 1, leadId: 1, createdAt: -1 });
applyAppendOnlyHooks(LeadHistorySchema);

export const LeadHistory: Model<ILeadHistoryDocument> =
  (mongoose.models.LeadHistory as Model<ILeadHistoryDocument> | undefined) ??
  mongoose.model<ILeadHistoryDocument>("LeadHistory", LeadHistorySchema);
