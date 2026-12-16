import { verifyPassword } from "@/server/auth/password";
import {
  serializeEmployee,
  serializePermissions,
  serializeWorkspace,
} from "@/server/auth/serializers";
import { setSessionCookie, signToken } from "@/server/auth/session";
import { AuthAccount, Employee, UserPermission, Workspace } from "@/server/models";
import { ok } from "@/server/utils/apiResponse";
import { ForbiddenError, UnauthorizedError } from "@/server/utils/errors";
import { apiHandler } from "@/server/utils/handler";
import { loginSchema } from "@/server/validators/auth";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

export const POST = apiHandler(async (req) => {
  const body: unknown = await req.json();
  const input = loginSchema.parse(body);

  const workspace = await Workspace.findOne({ slug: input.workspaceSlug });
  if (!workspace) {
    throw new UnauthorizedError("Invalid credentials");
  }

  const authAccount = await AuthAccount.findOne({
    workspaceId: workspace._id,
    email: input.email,
  }).select("+passwordHash");

  if (!authAccount) {
    throw new UnauthorizedError("Invalid credentials");
  }

  if (authAccount.accountStatus === "Pending") {
    throw new ForbiddenError("Account is pending activation", "ACCOUNT_PENDING");
  }

  if (authAccount.accountStatus === "Deactivated") {
    throw new ForbiddenError("Account is deactivated", "ACCOUNT_DEACTIVATED");
  }

  if (authAccount.lockedUntil && authAccount.lockedUntil.getTime() > Date.now()) {
    throw new ForbiddenError(
      "Account is temporarily locked due to multiple failed login attempts",
      "ACCOUNT_LOCKED"
    );
  }

  const isPasswordValid = await verifyPassword(authAccount.passwordHash ?? "", input.password);
  if (!isPasswordValid) {
    const attempts = authAccount.failedLoginAttempts + 1;
    authAccount.failedLoginAttempts = attempts;
    if (attempts >= MAX_FAILED_ATTEMPTS) {
      authAccount.lockedUntil = new Date(Date.now() + LOCKOUT_DURATION_MS);
    }
    await authAccount.save();
    throw new UnauthorizedError("Invalid credentials");
  }

  const [employee, userPermission] = await Promise.all([
    Employee.findOne({
      _id: authAccount.employeeId,
      workspaceId: workspace._id,
    }),
    UserPermission.findOne({
      employeeId: authAccount.employeeId,
      workspaceId: workspace._id,
    }),
  ]);

  if (!employee || employee.isArchived) {
    throw new ForbiddenError("Account is deactivated", "ACCOUNT_DEACTIVATED");
  }

  if (!userPermission) {
    throw new UnauthorizedError("Invalid credentials");
  }

  authAccount.failedLoginAttempts = 0;
  authAccount.lockedUntil = null;
  authAccount.lastLoginAt = new Date();
  await authAccount.save();

  const token = await signToken({
    employeeId: employee._id.toString(),
    workspaceId: workspace._id.toString(),
    sessionVersion: authAccount.sessionVersion,
  });

  const response = ok({
    employee: serializeEmployee(employee),
    permissions: serializePermissions(userPermission, employee.isWorkspaceOwner),
    workspace: serializeWorkspace(workspace),
  });
  setSessionCookie(response, token);

  return response;
});
