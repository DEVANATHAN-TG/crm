import mongoose, { Document, Model, Schema, Types } from "mongoose";

export interface IPipeline {
  workspaceId: Types.ObjectId;
  pipelineName: string;
  isDefault: boolean;
  isActive: boolean;
  isArchived: boolean;
  archivedAt?: Date | null;
  archivedBy?: Types.ObjectId | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IPipelineDocument extends IPipeline, Document {
  _id: Types.ObjectId;
}

const PipelineSchema = new Schema<IPipelineDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    pipelineName: {
      type: String,
      required: true,
      trim: true,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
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
    collection: "pipelines",
    timestamps: true,
  }
);

PipelineSchema.index(
  { workspaceId: 1, pipelineName: 1 },
  { unique: true, partialFilterExpression: { isArchived: false } }
);

PipelineSchema.index(
  { workspaceId: 1 },
  {
    name: "workspace_default_pipeline_unique",
    unique: true,
    partialFilterExpression: { isDefault: true, isArchived: false },
  }
);

export const Pipeline: Model<IPipelineDocument> =
  (mongoose.models.Pipeline as Model<IPipelineDocument> | undefined) ??
  mongoose.model<IPipelineDocument>("Pipeline", PipelineSchema);
