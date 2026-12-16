import mongoose, { Document, Model, Schema, Types } from "mongoose";
import {
  ALL_MODULES,
  ALLOWED_MODULE_ACTIONS,
  ModuleKey,
  ModulePermissionRule,
  SPECIAL_AUTHORITIES,
  SpecialAuthority,
  VISIBILITY_SCOPE_ORDER,
} from "@/server/types/rbac";

export interface IUserPermission {
  workspaceId: Types.ObjectId;
  employeeId: Types.ObjectId;
  modulePermissions: Record<ModuleKey, ModulePermissionRule>;
  specialAuthorities: SpecialAuthority[];
  createdAt: Date;
  updatedAt: Date;
}

export interface IUserPermissionDocument extends IUserPermission, Document {
  _id: Types.ObjectId;
}

const ModulePermissionRuleSchema = new Schema<ModulePermissionRule>(
  {
    actions: {
      type: [String],
      enum: [...ALLOWED_MODULE_ACTIONS],
      default: [],
    },
    scope: {
      type: String,
      enum: [...VISIBILITY_SCOPE_ORDER],
      default: "OwnRecords",
    },
  },
  { _id: false }
);

const modulePermissionsDefinition = ALL_MODULES.reduce<
  Record<ModuleKey, { type: typeof ModulePermissionRuleSchema; default: () => ModulePermissionRule }>
>(
  (acc, mod) => {
    acc[mod] = {
      type: ModulePermissionRuleSchema,
      default: () => ({ actions: [], scope: "OwnRecords" }),
    };
    return acc;
  },
  {} as Record<
    ModuleKey,
    { type: typeof ModulePermissionRuleSchema; default: () => ModulePermissionRule }
  >
);

const ModulePermissionsSchema = new Schema<Record<ModuleKey, ModulePermissionRule>>(
  modulePermissionsDefinition,
  { _id: false }
);

const UserPermissionSchema = new Schema<IUserPermissionDocument>(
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
    modulePermissions: {
      type: ModulePermissionsSchema,
      default: () =>
        ALL_MODULES.reduce<Record<ModuleKey, ModulePermissionRule>>(
          (acc, mod) => {
            acc[mod] = { actions: [], scope: "OwnRecords" };
            return acc;
          },
          {} as Record<ModuleKey, ModulePermissionRule>
        ),
    },
    specialAuthorities: {
      type: [String],
      enum: [...SPECIAL_AUTHORITIES],
      default: [],
    },
  },
  {
    collection: "user_permissions",
    timestamps: true,
  }
);

export const UserPermission: Model<IUserPermissionDocument> =
  (mongoose.models.UserPermission as Model<IUserPermissionDocument> | undefined) ??
  mongoose.model<IUserPermissionDocument>("UserPermission", UserPermissionSchema);
