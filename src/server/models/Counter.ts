import mongoose, { Document, Model, Schema, Types } from "mongoose";

export interface ICounter {
  workspaceId: Types.ObjectId;
  key: string;
  seq: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICounterDocument extends ICounter, Document {
  _id: Types.ObjectId;
}

const CounterSchema = new Schema<ICounterDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    key: {
      type: String,
      required: true,
      trim: true,
    },
    seq: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  {
    collection: "counters",
    timestamps: true,
  }
);

CounterSchema.index({ workspaceId: 1, key: 1 }, { unique: true });

export const Counter: Model<ICounterDocument> =
  (mongoose.models.Counter as Model<ICounterDocument> | undefined) ??
  mongoose.model<ICounterDocument>("Counter", CounterSchema);
