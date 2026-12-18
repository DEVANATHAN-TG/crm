import mongoose, { Document, Model, Schema, Types } from "mongoose";
import { applyAppendOnlyHooks } from "./appendOnly";

export interface IDealHistory {
  workspaceId: Types.ObjectId;
  dealId: Types.ObjectId;
  eventType: string;
  fromStageId?: Types.ObjectId | null;
  toStageId?: Types.ObjectId | null;
  previousValue?: unknown;
  newValue?: unknown;
  changedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface IDealHistoryDocument extends IDealHistory, Document {
  _id: Types.ObjectId;
}

const DealHistorySchema = new Schema<IDealHistoryDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    dealId: {
      type: Schema.Types.ObjectId,
      ref: "Deal",
      required: true,
      index: true,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
    },
    fromStageId: {
      type: Schema.Types.ObjectId,
      ref: "PipelineStage",
      default: null,
    },
    toStageId: {
      type: Schema.Types.ObjectId,
      ref: "PipelineStage",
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
    changedBy: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
  },
  {
    collection: "deal_histories",
    timestamps: true,
  }
);

DealHistorySchema.index({ workspaceId: 1, dealId: 1, createdAt: -1 });
applyAppendOnlyHooks(DealHistorySchema);

export const DealHistory: Model<IDealHistoryDocument> =
  (mongoose.models.DealHistory as Model<IDealHistoryDocument> | undefined) ??
  mongoose.model<IDealHistoryDocument>("DealHistory", DealHistorySchema);
