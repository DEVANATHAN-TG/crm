import mongoose, { Document, Model, Schema, Types } from "mongoose";

export type SupportIssueRequestType = "Issue" | "ChangeRequest";

export type SupportIssueCategory =
  | "Domain"
  | "HostingServer"
  | "SSL"
  | "Email"
  | "Bug"
  | "Performance"
  | "Other";

export type ChangeRequestType =
  | "ContentUpdate"
  | "DesignChange"
  | "NewFeature"
  | "Configuration"
  | "Integration"
  | "Other";

export type SupportIssueSeverity = "Low" | "Medium" | "High" | "Critical";
export type ChangeRequestPriority = "Low" | "Normal" | "High" | "Urgent";

export type SupportIssueStatus =
  | "Open"
  | "Triaged"
  | "InProgress"
  | "Resolved"
  | "Closed"
  | "Reopened"
  | "Submitted"
  | "UnderReview"
  | "Approved"
  | "Rejected"
  | "Completed";

export type SupportIssueChannel =
  | "Call"
  | "Email"
  | "Meeting"
  | "WhatsApp"
  | "Portal"
  | "Other";

export const SUPPORT_ISSUE_CATEGORIES: readonly SupportIssueCategory[] = [
  "Domain",
  "HostingServer",
  "SSL",
  "Email",
  "Bug",
  "Performance",
  "Other",
] as const;

export const CHANGE_REQUEST_TYPES: readonly ChangeRequestType[] = [
  "ContentUpdate",
  "DesignChange",
  "NewFeature",
  "Configuration",
  "Integration",
  "Other",
] as const;

export const SUPPORT_ISSUE_REQUEST_TYPES: readonly SupportIssueRequestType[] = [
  "Issue",
  "ChangeRequest",
] as const;

export const SUPPORT_ISSUE_STATUSES: readonly SupportIssueStatus[] = [
  "Open",
  "Triaged",
  "InProgress",
  "Resolved",
  "Closed",
  "Reopened",
  "Submitted",
  "UnderReview",
  "Approved",
  "Rejected",
  "Completed",
] as const;

export interface ISupportIssue {
  workspaceId: Types.ObjectId;
  issueNumber: string;
  title: string;
  description: string;
  companyId: Types.ObjectId;
  contactId?: Types.ObjectId | null;
  dealId?: Types.ObjectId | null;
  serviceType: string;
  requestType: SupportIssueRequestType;
  // Issue-specific fields
  category?: SupportIssueCategory | null;
  severity?: SupportIssueSeverity | null;
  affectedUrl?: string;
  occurredAt?: Date | null;
  // ChangeRequest-specific fields
  changeType?: ChangeRequestType | null;
  priority?: ChangeRequestPriority | null;
  neededByDate?: Date | null;
  billable?: boolean;
  estimatedHours?: number | null;
  rejectionReason?: string;
  // Common fields
  status: SupportIssueStatus;
  channel: SupportIssueChannel;
  assignedEmployeeId?: Types.ObjectId | null;
  capaId?: Types.ObjectId | null;
  reportedAt: Date;
  resolvedAt?: Date | null;
  resolutionNotes?: string;
  createdBy: Types.ObjectId;
  isArchived: boolean;
  archivedAt?: Date | null;
  archivedBy?: Types.ObjectId | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ISupportIssueDocument extends ISupportIssue, Document {
  _id: Types.ObjectId;
}

const SupportIssueSchema = new Schema<ISupportIssueDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    issueNumber: {
      type: String,
      required: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "Company",
      required: true,
    },
    contactId: {
      type: Schema.Types.ObjectId,
      ref: "Contact",
      default: null,
    },
    dealId: {
      type: Schema.Types.ObjectId,
      ref: "Deal",
      default: null,
    },
    serviceType: {
      type: String,
      required: true,
      trim: true,
    },
    requestType: {
      type: String,
      enum: [...SUPPORT_ISSUE_REQUEST_TYPES],
      default: "Issue",
      required: true,
      immutable: true,
    },
    category: {
      type: String,
      enum: [...SUPPORT_ISSUE_CATEGORIES],
      default: null,
    },
    severity: {
      type: String,
      enum: ["Low", "Medium", "High", "Critical"],
      default: null,
    },
    affectedUrl: {
      type: String,
      trim: true,
    },
    occurredAt: {
      type: Date,
      default: null,
    },
    changeType: {
      type: String,
      enum: [...CHANGE_REQUEST_TYPES],
      default: null,
    },
    priority: {
      type: String,
      enum: ["Low", "Normal", "High", "Urgent"],
      default: null,
    },
    neededByDate: {
      type: Date,
      default: null,
    },
    billable: {
      type: Boolean,
      default: false,
    },
    estimatedHours: {
      type: Number,
      default: null,
      min: 0,
    },
    rejectionReason: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: [...SUPPORT_ISSUE_STATUSES],
      default: "Open",
      required: true,
    },
    channel: {
      type: String,
      enum: ["Call", "Email", "Meeting", "WhatsApp", "Portal", "Other"],
      required: true,
    },
    assignedEmployeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
    },
    capaId: {
      type: Schema.Types.ObjectId,
      ref: "Capa",
      default: null,
    },
    reportedAt: {
      type: Date,
      required: true,
      default: () => new Date(),
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolutionNotes: {
      type: String,
      trim: true,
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
    collection: "support_issues",
    timestamps: true,
  }
);

SupportIssueSchema.index({ workspaceId: 1, issueNumber: 1 }, { unique: true });
SupportIssueSchema.index({
  workspaceId: 1,
  requestType: 1,
  serviceType: 1,
  category: 1,
  status: 1,
});
SupportIssueSchema.index({ workspaceId: 1, companyId: 1 });
SupportIssueSchema.index({ workspaceId: 1, dealId: 1 });
SupportIssueSchema.index({ workspaceId: 1, capaId: 1 });
SupportIssueSchema.index({ title: "text", description: "text" });

export const SupportIssue: Model<ISupportIssueDocument> =
  (mongoose.models.SupportIssue as Model<ISupportIssueDocument> | undefined) ??
  mongoose.model<ISupportIssueDocument>("SupportIssue", SupportIssueSchema);
