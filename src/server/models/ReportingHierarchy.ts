import mongoose, { Document, Model, Schema, Types } from "mongoose";

export interface IReportingHierarchy {
  workspaceId: Types.ObjectId;
  employeeId: Types.ObjectId;
  supervisorEmployeeId?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IReportingHierarchyDocument extends IReportingHierarchy, Document {
  _id: Types.ObjectId;
}

const ReportingHierarchySchema = new Schema<IReportingHierarchyDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      unique: true,
    },
    supervisorEmployeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
      index: true,
    },
  },
  {
    collection: "reporting_hierarchies",
    timestamps: true,
  }
);

export const ReportingHierarchy: Model<IReportingHierarchyDocument> =
  (mongoose.models.ReportingHierarchy as Model<IReportingHierarchyDocument> | undefined) ??
  mongoose.model<IReportingHierarchyDocument>("ReportingHierarchy", ReportingHierarchySchema);
