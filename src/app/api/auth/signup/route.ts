import mongoose from "mongoose";
import { hashPassword } from "@/server/auth/password";
import {
  serializeEmployee,
  serializePermissions,
  serializeWorkspace,
} from "@/server/auth/serializers";
import { setSessionCookie, signToken } from "@/server/auth/session";
import {
  AuthAccount,
  Employee,
  Pipeline,
  PipelineStage,
  UserPermission,
  Workspace,
} from "@/server/models";
import {
  ALL_MODULES,
  ALLOWED_MODULE_ACTIONS,
  ModuleKey,
  ModulePermissionRule,
  SPECIAL_AUTHORITIES,
} from "@/server/types/rbac";
import { ok } from "@/server/utils/apiResponse";
import { ConflictError } from "@/server/utils/errors";
import { apiHandler } from "@/server/utils/handler";
import {
  appendRandomSlugSuffix,
  generateUniqueSlug,
  slugify,
} from "@/server/utils/slug";
import { signupSchema } from "@/server/validators/auth";

interface MongoDupKeyError {
  code: number;
  keyPattern?: Record<string, unknown>;
}

function isMongoDupKeyError(error: unknown): error is MongoDupKeyError {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === 11000
  );
}

function isTransientTransactionError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if (
    "hasErrorLabel" in error &&
    typeof (error as { hasErrorLabel: unknown }).hasErrorLabel === "function" &&
    (error as { hasErrorLabel: (label: string) => boolean }).hasErrorLabel(
      "TransientTransactionError"
    )
  ) {
    return true;
  }
  return "code" in error && (error as { code: unknown }).code === 112;
}

const MAX_SIGNUP_RETRIES = 5;

export const POST = apiHandler(async (req) => {
  const body: unknown = await req.json();
  const input = signupSchema.parse(body);

  const [existingAuth, existingEmployee] = await Promise.all([
    AuthAccount.findOne({ email: input.email }).lean(),
    Employee.findOne({ email: input.email }).lean(),
  ]);
  if (existingAuth || existingEmployee) {
    throw new ConflictError(
      "This email is already registered",
      undefined,
      "EMAIL_ALREADY_REGISTERED"
    );
  }

  const passwordHash = await hashPassword(input.password);
  const fullModulePermissions = ALL_MODULES.reduce<Record<ModuleKey, ModulePermissionRule>>(
    (acc, mod) => {
      acc[mod] = {
        actions: [...ALLOWED_MODULE_ACTIONS],
        scope: "AllWorkspaceRecords",
      };
      return acc;
    },
    {} as Record<ModuleKey, ModulePermissionRule>
  );

  // Ensure collections and indexes are initialized before starting a multi-document transaction
  await Promise.all([
    Workspace.init(),
    Employee.init(),
    AuthAccount.init(),
    UserPermission.init(),
    Pipeline.init(),
    PipelineStage.init(),
  ]);

  let slug = await generateUniqueSlug(input.companyName);

  for (let attempt = 0; attempt < MAX_SIGNUP_RETRIES; attempt += 1) {
    const session = await mongoose.startSession();
    try {
      session.startTransaction();

      const [workspace] = await Workspace.create(
        [
          {
            companyName: input.companyName,
            slug,
          },
        ],
        { session, ordered: true }
      );

      const [employee] = await Employee.create(
        [
          {
            workspaceId: workspace._id,
            fullName: input.fullName,
            email: input.email,
            isWorkspaceOwner: true,
          },
        ],
        { session, ordered: true }
      );

      await AuthAccount.create(
        [
          {
            workspaceId: workspace._id,
            employeeId: employee._id,
            email: input.email,
            passwordHash,
            accountStatus: "Active",
            sessionVersion: 0,
            lastLoginAt: new Date(),
          },
        ],
        { session, ordered: true }
      );

      const [userPermission] = await UserPermission.create(
        [
          {
            workspaceId: workspace._id,
            employeeId: employee._id,
            modulePermissions: fullModulePermissions,
            specialAuthorities: [...SPECIAL_AUTHORITIES],
          },
        ],
        { session, ordered: true }
      );

      workspace.ownerEmployeeId = employee._id;
      workspace.leadIntakeEmployeeId = employee._id;
      await workspace.save({ session });

      const [defaultPipeline] = await Pipeline.create(
        [
          {
            workspaceId: workspace._id,
            pipelineName: "Sales Pipeline",
            isDefault: true,
            isActive: true,
          },
        ],
        { session, ordered: true }
      );

      await PipelineStage.create(
        [
          {
            workspaceId: workspace._id,
            pipelineId: defaultPipeline._id,
            stageName: "Qualification",
            stageOrder: 1,
            stageCategory: "Open",
            probability: 25,
          },
          {
            workspaceId: workspace._id,
            pipelineId: defaultPipeline._id,
            stageName: "Proposal",
            stageOrder: 2,
            stageCategory: "Open",
            probability: 50,
          },
          {
            workspaceId: workspace._id,
            pipelineId: defaultPipeline._id,
            stageName: "Closed Won",
            stageOrder: 3,
            stageCategory: "Won",
            probability: 100,
          },
          {
            workspaceId: workspace._id,
            pipelineId: defaultPipeline._id,
            stageName: "Closed Lost",
            stageOrder: 4,
            stageCategory: "Lost",
            probability: 0,
          },
        ],
        { session, ordered: true }
      );

      await session.commitTransaction();

      const token = await signToken({
        employeeId: employee._id.toString(),
        workspaceId: workspace._id.toString(),
        sessionVersion: 0,
      });

      const response = ok(
        {
          employee: serializeEmployee(employee),
          permissions: serializePermissions(userPermission, employee.isWorkspaceOwner),
          workspace: serializeWorkspace(workspace),
        },
        201
      );
      setSessionCookie(response, token);

      return response;
    } catch (error) {
      await session.abortTransaction();

      if (isMongoDupKeyError(error)) {
        const keyPattern = error.keyPattern ?? {};
        if ("email" in keyPattern) {
          throw new ConflictError(
            "This email is already registered",
            undefined,
            "EMAIL_ALREADY_REGISTERED"
          );
        }
        if ("slug" in keyPattern && attempt < MAX_SIGNUP_RETRIES - 1) {
          slug = appendRandomSlugSuffix(slugify(input.companyName));
          continue;
        }
      }

      if (isTransientTransactionError(error) && attempt < MAX_SIGNUP_RETRIES - 1) {
        continue;
      }

      throw error;
    } finally {
      await session.endSession();
    }
  }

  throw new ConflictError("Unable to allocate a unique workspace slug. Please retry.");
});
