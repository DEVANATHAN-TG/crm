import mongoose, { Document, Model, Schema, Types } from "mongoose";

export type AccountStatus = "Pending" | "Active" | "Deactivated";

export interface IAuthAccount {
  workspaceId: Types.ObjectId;
  employeeId: Types.ObjectId;
  email: string;
  passwordHash?: string;
  accountStatus: AccountStatus;
  sessionVersion: number;
  failedLoginAttempts: number;
  lockedUntil?: Date | null;
  activationTokenHash?: string | null;
  activationExpiresAt?: Date | null;
  resetTokenHash?: string | null;
  resetExpiresAt?: Date | null;
  lastLoginAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IAuthAccountDocument extends IAuthAccount, Document {
  _id: Types.ObjectId;
}

const AuthAccountSchema = new Schema<IAuthAccountDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      unique: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      select: false,
    },
    accountStatus: {
      type: String,
      enum: ["Pending", "Active", "Deactivated"],
      default: "Pending",
    },
    sessionVersion: {
      type: Number,
      default: 0,
    },
    failedLoginAttempts: {
      type: Number,
      default: 0,
    },
    lockedUntil: {
      type: Date,
      default: null,
    },
    activationTokenHash: {
      type: String,
      select: false,
      default: null,
    },
    activationExpiresAt: {
      type: Date,
      default: null,
    },
    resetTokenHash: {
      type: String,
      select: false,
      default: null,
    },
    resetExpiresAt: {
      type: Date,
      default: null,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: "auth_accounts",
    timestamps: true,
  }
);

AuthAccountSchema.index({ email: 1 }, { unique: true });
AuthAccountSchema.index({ workspaceId: 1, email: 1 });

export const AuthAccount: Model<IAuthAccountDocument> =
  (mongoose.models.AuthAccount as Model<IAuthAccountDocument> | undefined) ??
  mongoose.model<IAuthAccountDocument>("AuthAccount", AuthAccountSchema);
