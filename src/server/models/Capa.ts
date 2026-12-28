import mongoose, { Document, Model, Schema, Types } from "mongoose";
import {
  SUPPORT_ISSUE_CATEGORIES,
  type SupportIssueCategory,
  type SupportIssueSeverity,
} from "./SupportIssue";

export type CapaRootCauseCategory =
  | "Code"
  | "Config"
  | "HostingProvider"
  | "ThirdParty"
  | "Process"
  | "Training"
  | "Design"
  | "Other";

export type CapaStatus =
  | "Open"
  | "RootCauseAnalysis"
  | "ActionPlanned"
  | "InProgress"
  | "Verification"
  | "Closed"
  | "Cancelled";

export type CapaEffectivenessResult = "Effective" | "NotEffective";

export interface ICapaEffectivenessCheck {
  dueAt?: Date | null;
  result?: CapaEffectivenessResult | null;
  notes?: string;
  verifiedBy?: Types.ObjectId | null;
  verifiedAt?: Date | null;
}

export interface ICapa {
  workspaceId: Types.ObjectId;
  capaNumber: string;
  title: string;
  serviceType: string;
  category: SupportIssueCategory;
  problemStatement: string;
  rootCause?: string;
  rootCauseCategory?: CapaRootCauseCategory | null;
  severity: SupportIssueSeverity;
  status: CapaStatus;
  ownerEmployeeId: Types.ObjectId;
  targetDate?: Date | null;
  effectivenessCheck?: ICapaEffectivenessCheck;
  recurrenceCount: number;
  closedAt?: Date | null;
  createdBy: Types.ObjectId;
  isArchived: boolean;
  archivedAt?: Date | null;
  archivedBy?: Types.ObjectId | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICapaDocument extends ICapa, Document {
  _id: Types.ObjectId;
}

const CapaEffectivenessCheckSchema = new Schema<ICapaEffectivenessCheck>(
  {
    dueAt: { type: Date, default: null },
    result: {
      type: String,
      enum: ["Effective", "NotEffective"],
      default: null,
    },
    notes: { type: String, trim: true },
    verifiedBy: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
    },
    verifiedAt: { type: Date, default: null },
  },
  { _id: false }
);

const CapaSchema = new Schema<ICapaDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    capaNumber: {
      type: String,
      required: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    serviceType: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: [...SUPPORT_ISSUE_CATEGORIES],
      required: true,
    },
    problemStatement: {
      type: String,
      required: true,
      trim: true,
    },
    rootCause: {
      type: String,
      trim: true,
    },
    rootCauseCategory: {
      type: String,
      enum: [
        "Code",
        "Config",
        "HostingProvider",
        "ThirdParty",
        "Process",
        "Training",
        "Design",
        "Other",
      ],
      default: null,
    },
    severity: {
      type: String,
      enum: ["Low", "Medium", "High", "Critical"],
      required: true,
    },
    status: {
      type: String,
      enum: [
        "Open",
        "RootCauseAnalysis",
        "ActionPlanned",
        "InProgress",
        "Verification",
        "Closed",
        "Cancelled",
      ],
      default: "Open",
      required: true,
    },
    ownerEmployeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      index: true,
    },
    targetDate: {
      type: Date,
      default: null,
    },
    effectivenessCheck: {
      type: CapaEffectivenessCheckSchema,
      default: () => ({}),
    },
    recurrenceCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      immutable: true,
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
    collection: "capas",
    timestamps: true,
  }
);

CapaSchema.index({ workspaceId: 1, capaNumber: 1 }, { unique: true });
CapaSchema.index({ workspaceId: 1, serviceType: 1, category: 1, status: 1 });

export const Capa: Model<ICapaDocument> =
  (mongoose.models.Capa as Model<ICapaDocument> | undefined) ??
  mongoose.model<ICapaDocument>("Capa", CapaSchema);
