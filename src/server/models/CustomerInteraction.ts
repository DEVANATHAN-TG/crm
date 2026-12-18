import mongoose, { Document, Model, Schema, Types } from "mongoose";
import { applyAppendOnlyHooks } from "./appendOnly";

export type InteractionEntityType = "Lead" | "Company";
export type InteractionChannel = "Call" | "Email" | "Meeting" | "WhatsApp" | "Note";
export type InteractionDirection = "Outbound" | "Inbound" | "Internal";

export interface ICustomerInteraction {
  workspaceId: Types.ObjectId;
  entityType: InteractionEntityType;
  entityId: Types.ObjectId;
  contactId?: Types.ObjectId | null;
  dealId?: Types.ObjectId | null;
  channel: InteractionChannel;
  direction: InteractionDirection;
  summary: string;
  occurredAt: Date;
  performedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICustomerInteractionDocument extends ICustomerInteraction, Document {
  _id: Types.ObjectId;
}

const CustomerInteractionSchema = new Schema<ICustomerInteractionDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    entityType: {
      type: String,
      enum: ["Lead", "Company"],
      required: true,
    },
    entityId: {
      type: Schema.Types.ObjectId,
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
    channel: {
      type: String,
      enum: ["Call", "Email", "Meeting", "WhatsApp", "Note"],
      required: true,
    },
    direction: {
      type: String,
      enum: ["Outbound", "Inbound", "Internal"],
      required: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
    },
    occurredAt: {
      type: Date,
      required: true,
      default: () => new Date(),
    },
    performedBy: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
  },
  {
    collection: "customer_interactions",
    timestamps: true,
  }
);

CustomerInteractionSchema.index({ workspaceId: 1, entityType: 1, entityId: 1, occurredAt: -1 });
applyAppendOnlyHooks(CustomerInteractionSchema);

export const CustomerInteraction: Model<ICustomerInteractionDocument> =
  (mongoose.models.CustomerInteraction as Model<ICustomerInteractionDocument> | undefined) ??
  mongoose.model<ICustomerInteractionDocument>(
    "CustomerInteraction",
    CustomerInteractionSchema
  );
