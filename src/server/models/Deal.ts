import mongoose, { Document, Model, Schema, Types } from "mongoose";

export type ClosureStatus = "Open" | "Won" | "Lost";

export interface IDeal {
  workspaceId: Types.ObjectId;
  dealName: string;
  companyId: Types.ObjectId;
  contactId?: Types.ObjectId | null;
  pipelineId: Types.ObjectId;
  dealStageId: Types.ObjectId;
  sourceLeadId?: Types.ObjectId | null;
  serviceProduct?: string;
  dealValue: Types.Decimal128;
  expectedClosingDate?: Date | null;
  assignedEmployeeId?: Types.ObjectId | null;
  createdBy: Types.ObjectId;
  closureStatus: ClosureStatus;
  lostReason?: string | null;
  closedAt?: Date | null;
  isArchived: boolean;
  archivedAt?: Date | null;
  archivedBy?: Types.ObjectId | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IDealDocument extends IDeal, Document {
  _id: Types.ObjectId;
}

const DealSchema = new Schema<IDealDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    dealName: {
      type: String,
      required: true,
      trim: true,
    },
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    contactId: {
      type: Schema.Types.ObjectId,
      ref: "Contact",
      default: null,
    },
    pipelineId: {
      type: Schema.Types.ObjectId,
      ref: "Pipeline",
      required: true,
      index: true,
    },
    dealStageId: {
      type: Schema.Types.ObjectId,
      ref: "PipelineStage",
      required: true,
      index: true,
    },
    sourceLeadId: {
      type: Schema.Types.ObjectId,
      ref: "Lead",
      default: null,
    },
    serviceProduct: {
      type: String,
      trim: true,
    },
    dealValue: {
      type: Schema.Types.Decimal128,
      required: true,
      validate: {
        validator: (value: Types.Decimal128): boolean => Number(value.toString()) >= 0,
        message: "Deal value must be greater than or equal to 0",
      },
    },
    expectedClosingDate: {
      type: Date,
      default: null,
    },
    assignedEmployeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      immutable: true,
    },
    closureStatus: {
      type: String,
      enum: ["Open", "Won", "Lost"],
      default: "Open",
    },
    lostReason: {
      type: String,
      trim: true,
      default: null,
    },
    closedAt: {
      type: Date,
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
    collection: "deals",
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        if (ret.dealValue !== undefined && ret.dealValue !== null) {
          ret.dealValue = Number(ret.dealValue.toString());
        }
        return ret;
      },
    },
  }
);

export const Deal: Model<IDealDocument> =
  (mongoose.models.Deal as Model<IDealDocument> | undefined) ??
  mongoose.model<IDealDocument>("Deal", DealSchema);
