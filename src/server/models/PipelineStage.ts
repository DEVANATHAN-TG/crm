import mongoose, { Document, Model, Schema, Types } from "mongoose";

export type StageCategory = "Open" | "Won" | "Lost";

export interface IPipelineStage {
  workspaceId: Types.ObjectId;
  pipelineId: Types.ObjectId;
  stageName: string;
  stageOrder: number;
  stageCategory: StageCategory;
  probability: number;
  isArchived: boolean;
  archivedAt?: Date | null;
  archivedBy?: Types.ObjectId | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IPipelineStageDocument extends IPipelineStage, Document {
  _id: Types.ObjectId;
}

const PipelineStageSchema = new Schema<IPipelineStageDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    pipelineId: {
      type: Schema.Types.ObjectId,
      ref: "Pipeline",
      required: true,
      index: true,
    },
    stageName: {
      type: String,
      required: true,
      trim: true,
    },
    stageOrder: {
      type: Number,
      required: true,
      min: 1,
      index: true,
    },
    stageCategory: {
      type: String,
      enum: ["Open", "Won", "Lost"],
      required: true,
    },
    probability: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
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
    collection: "pipeline_stages",
    timestamps: true,
  }
);

PipelineStageSchema.index(
  { workspaceId: 1, pipelineId: 1, stageName: 1 },
  { unique: true, partialFilterExpression: { isArchived: false } }
);

export const PipelineStage: Model<IPipelineStageDocument> =
  (mongoose.models.PipelineStage as Model<IPipelineStageDocument> | undefined) ??
  mongoose.model<IPipelineStageDocument>("PipelineStage", PipelineStageSchema);
