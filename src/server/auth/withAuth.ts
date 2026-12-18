import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifyToken } from "@/server/auth/session";
import { SerializedPermissions, serializePermissions } from "@/server/auth/serializers";
import { AuthAccount, Employee, UserPermission } from "@/server/models";
import { UnauthorizedError } from "@/server/utils/errors";
import { apiHandler, RouteContext, RouteHandler } from "@/server/utils/handler";

export interface AuthContext {
  employeeId: string;
  workspaceId: string;
  permissions: SerializedPermissions;
  isWorkspaceOwner: boolean;
}

export type AuthenticatedHandler<TParams = Record<string, string>> = (
  req: NextRequest,
  context: RouteContext<TParams>,
  auth: AuthContext
) => Promise<NextResponse> | NextResponse;

export function withAuth<TParams = Record<string, string>>(
  fn: AuthenticatedHandler<TParams>
): RouteHandler<TParams> {
  return apiHandler<TParams>(async (req, context) => {
    const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (!token) {
      throw new UnauthorizedError("Authentication required");
    }

    const payload = await verifyToken(token);
    if (!payload) {
      throw new UnauthorizedError("Invalid or expired session");
    }

    const authAccount = await AuthAccount.findOne({
      employeeId: payload.employeeId,
      workspaceId: payload.workspaceId,
    });

    if (
      !authAccount ||
      authAccount.accountStatus !== "Active" ||
      authAccount.sessionVersion !== payload.sessionVersion
    ) {
      throw new UnauthorizedError("Session is no longer valid");
    }

    const [employee, userPermission] = await Promise.all([
      Employee.findOne({
        _id: payload.employeeId,
        workspaceId: payload.workspaceId,
        isArchived: false,
      }),
      UserPermission.findOne({
        employeeId: payload.employeeId,
        workspaceId: payload.workspaceId,
      }),
    ]);

    if (!employee || !userPermission) {
      throw new UnauthorizedError("Account permissions could not be resolved");
    }

    const auth: AuthContext = {
      employeeId: payload.employeeId,
      workspaceId: payload.workspaceId,
      permissions: serializePermissions(userPermission, employee.isWorkspaceOwner),
      isWorkspaceOwner: employee.isWorkspaceOwner,
    };

    return fn(req, context, auth);
  });
}
