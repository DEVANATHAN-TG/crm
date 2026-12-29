import mongoose, { Document, Model, Schema, Types } from "mongoose";

export type LeadStatus =
  | "New"
  | "Contacted"
  | "Qualified"
  | "Proposal Sent"
  | "Negotiation"
  | "Won"
  | "Lost";

export interface ILead {
  workspaceId: Types.ObjectId;
  fullName: string;
  emailAddress: string;
  phoneNumber?: string;
  companyName?: string;
  serviceInterested?: string;
  leadSource?: string;
  leadStatus: LeadStatus;
  createdBy: Types.ObjectId;
  assignedEmployeeId?: Types.ObjectId | null;
  assignedBy?: Types.ObjectId | null;
  assignedAt?: Date | null;
  additionalNotes?: string;
  convertedAt?: Date | null;
  convertedCompanyId?: Types.ObjectId | null;
  convertedContactId?: Types.ObjectId | null;
  convertedDealId?: Types.ObjectId | null;
  isArchived: boolean;
  archivedAt?: Date | null;
  archivedBy?: Types.ObjectId | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ILeadDocument extends ILead, Document {
  _id: Types.ObjectId;
}

const LeadSchema = new Schema<ILeadDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    emailAddress: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    phoneNumber: {
      type: String,
      trim: true,
    },
    companyName: {
      type: String,
      trim: true,
    },
    serviceInterested: {
      type: String,
      trim: true,
    },
    leadSource: {
      type: String,
      trim: true,
    },
    leadStatus: {
      type: String,
      enum: ["New", "Contacted", "Qualified", "Proposal Sent", "Negotiation", "Won", "Lost"],
      default: "New",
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
    assignedBy: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
    },
    assignedAt: {
      type: Date,
      default: null,
    },
    additionalNotes: {
      type: String,
      trim: true,
    },
    convertedAt: {
      type: Date,
      default: null,
    },
    convertedCompanyId: {
      type: Schema.Types.ObjectId,
      ref: "Company",
      default: null,
    },
    convertedContactId: {
      type: Schema.Types.ObjectId,
      ref: "Contact",
      default: null,
    },
    convertedDealId: {
      type: Schema.Types.ObjectId,
      ref: "Deal",
      default: null,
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
    collection: "leads",
    timestamps: true,
  }
);

LeadSchema.index(
  { workspaceId: 1, emailAddress: 1 },
  { unique: true, partialFilterExpression: { isArchived: false } }
);

LeadSchema.index(
  { workspaceId: 1, phoneNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { isArchived: false, phoneNumber: { $type: "string" } },
  }
);

export const Lead: Model<ILeadDocument> =
  (mongoose.models.Lead as Model<ILeadDocument> | undefined) ??
  mongoose.model<ILeadDocument>("Lead", LeadSchema);
