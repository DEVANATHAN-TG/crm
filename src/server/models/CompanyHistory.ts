import mongoose, { Document, Model, Schema, Types } from "mongoose";
import { applyAppendOnlyHooks } from "./appendOnly";

export interface ICompanyHistory {
  workspaceId: Types.ObjectId;
  companyId: Types.ObjectId;
  actionType: string;
  previousValue?: unknown;
  newValue?: unknown;
  performedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICompanyHistoryDocument extends ICompanyHistory, Document {
  _id: Types.ObjectId;
}

const CompanyHistorySchema = new Schema<ICompanyHistoryDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "Company",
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
    collection: "company_histories",
    timestamps: true,
  }
);

CompanyHistorySchema.index({ workspaceId: 1, companyId: 1, createdAt: -1 });
applyAppendOnlyHooks(CompanyHistorySchema);

export const CompanyHistory: Model<ICompanyHistoryDocument> =
  (mongoose.models.CompanyHistory as Model<ICompanyHistoryDocument> | undefined) ??
  mongoose.model<ICompanyHistoryDocument>("CompanyHistory", CompanyHistorySchema);
