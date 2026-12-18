import mongoose, { Document, Model, Schema, Types } from "mongoose";

export interface IContact {
  workspaceId: Types.ObjectId;
  fullName: string;
  email?: string;
  phone?: string;
  companyId?: Types.ObjectId | null;
  assignedEmployeeId?: Types.ObjectId | null;
  sourceLeadId?: Types.ObjectId | null;
  isPrimary: boolean;
  createdBy: Types.ObjectId;
  isArchived: boolean;
  archivedAt?: Date | null;
  archivedBy?: Types.ObjectId | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IContactDocument extends IContact, Document {
  _id: Types.ObjectId;
}

const ContactSchema = new Schema<IContactDocument>(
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
    email: {
      type: String,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "Company",
      default: null,
      index: true,
    },
    assignedEmployeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
      index: true,
    },
    sourceLeadId: {
      type: Schema.Types.ObjectId,
      ref: "Lead",
      default: null,
    },
    isPrimary: {
      type: Boolean,
      default: false,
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
    collection: "contacts",
    timestamps: true,
  }
);

ContactSchema.index(
  { workspaceId: 1, email: 1 },
  {
    unique: true,
    partialFilterExpression: { isArchived: false, email: { $type: "string" } },
  }
);

export const Contact: Model<IContactDocument> =
  (mongoose.models.Contact as Model<IContactDocument> | undefined) ??
  mongoose.model<IContactDocument>("Contact", ContactSchema);
