import mongoose, { Document, Model, Schema, Types } from "mongoose";

export interface ICompany {
  workspaceId: Types.ObjectId;
  companyName: string;
  industry?: string;
  website?: string;
  createdBy: Types.ObjectId;
  assignedEmployeeId?: Types.ObjectId | null;
  isArchived: boolean;
  archivedAt?: Date | null;
  archivedBy?: Types.ObjectId | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICompanyDocument extends ICompany, Document {
  _id: Types.ObjectId;
}

const CompanySchema = new Schema<ICompanyDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    companyName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    industry: {
      type: String,
      trim: true,
    },
    website: {
      type: String,
      trim: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      immutable: true,
    },
    assignedEmployeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
      index: true,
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
    collection: "companies",
    timestamps: true,
  }
);

export const Company: Model<ICompanyDocument> =
  (mongoose.models.Company as Model<ICompanyDocument> | undefined) ??
  mongoose.model<ICompanyDocument>("Company", CompanySchema);
