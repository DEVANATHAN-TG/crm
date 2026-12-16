import mongoose from "mongoose";
import { hashPassword } from "@/server/auth/password";
import {
  serializeEmployee,
  serializePermissions,
  serializeWorkspace,
} from "@/server/auth/serializers";
import { setSessionCookie, signToken } from "@/server/auth/session";
import { AuthAccount, Employee, UserPermission, Workspace } from "@/server/models";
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
import { signupSchema } from "@/server/validators/auth";

export const POST = apiHandler(async (req) => {
  const body: unknown = await req.json();
  const input = signupSchema.parse(body);

  const existingWorkspace = await Workspace.findOne({ slug: input.slug }).lean();
  if (existingWorkspace) {
    throw new ConflictError("Workspace slug is already taken");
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

  const session = await mongoose.startSession();
  try {
    session.startTransaction();

    const [workspace] = await Workspace.create(
      [
        {
          companyName: input.companyName,
          slug: input.slug,
        },
      ],
      { session }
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
      { session }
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
      { session }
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
      { session }
    );

    workspace.ownerEmployeeId = employee._id;
    workspace.leadIntakeEmployeeId = employee._id;
    await workspace.save({ session });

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
    throw error;
  } finally {
    await session.endSession();
  }
});
