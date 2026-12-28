import mongoose, { Document, Model, Schema, Types } from "mongoose";

export type CapaActionType = "Corrective" | "Preventive";
export type CapaActionStatus = "Pending" | "InProgress" | "Done" | "Cancelled";

export interface ICapaAction {
  workspaceId: Types.ObjectId;
  capaId: Types.ObjectId;
  actionType: CapaActionType;
  description: string;
  assignedEmployeeId: Types.ObjectId;
  dueAt: Date;
  status: CapaActionStatus;
  completedAt?: Date | null;
  notes?: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICapaActionDocument extends ICapaAction, Document {
  _id: Types.ObjectId;
}

const CapaActionSchema = new Schema<ICapaActionDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    capaId: {
      type: Schema.Types.ObjectId,
      ref: "Capa",
      required: true,
      index: true,
    },
    actionType: {
      type: String,
      enum: ["Corrective", "Preventive"],
      required: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    assignedEmployeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      index: true,
    },
    dueAt: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ["Pending", "InProgress", "Done", "Cancelled"],
      default: "Pending",
      required: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      trim: true,
    },
    version: {
      type: Number,
      default: 0,
    },
  },
  {
    collection: "capa_actions",
    timestamps: true,
  }
);

CapaActionSchema.index({ workspaceId: 1, capaId: 1, status: 1 });

export const CapaAction: Model<ICapaActionDocument> =
  (mongoose.models.CapaAction as Model<ICapaActionDocument> | undefined) ??
  mongoose.model<ICapaActionDocument>("CapaAction", CapaActionSchema);
