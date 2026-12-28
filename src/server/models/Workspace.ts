import mongoose, { Document, Model, Schema, Types } from "mongoose";

export const DEFAULT_SERVICE_TYPES = [
  "Website Development",
  "Web Hosting",
  "Domain & DNS",
  "Mobile App",
  "SEO",
  "Maintenance",
] as const;

export interface IWorkspace {
  companyName: string;
  slug: string;
  logo?: string;
  currencyCode: string;
  timeZone: string;
  ownerEmployeeId?: Types.ObjectId;
  leadIntakeEmployeeId?: Types.ObjectId;
  leadSources: string[];
  serviceTypes: string[];
  leadWebhookKeyHash?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IWorkspaceDocument extends IWorkspace, Document {
  _id: Types.ObjectId;
}

const WorkspaceSchema = new Schema<IWorkspaceDocument>(
  {
    companyName: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9-]+$/,
    },
    logo: {
      type: String,
      trim: true,
    },
    currencyCode: {
      type: String,
      default: "USD",
      uppercase: true,
      trim: true,
      match: /^[A-Z]{3}$/,
    },
    timeZone: {
      type: String,
      default: "UTC",
      trim: true,
    },
    ownerEmployeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      index: true,
    },
    leadIntakeEmployeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
    },
    leadSources: {
      type: [String],
      default: ["Website", "Referral", "Manual"],
    },
    serviceTypes: {
      type: [String],
      default: () => [...DEFAULT_SERVICE_TYPES],
    },
    leadWebhookKeyHash: {
      type: String,
    },
  },
  {
    collection: "workspaces",
    timestamps: true,
  }
);

export const Workspace: Model<IWorkspaceDocument> =
  (mongoose.models.Workspace as Model<IWorkspaceDocument> | undefined) ??
  mongoose.model<IWorkspaceDocument>("Workspace", WorkspaceSchema);
