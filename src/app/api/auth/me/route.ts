import { serializeEmployee, serializeWorkspace } from "@/server/auth/serializers";
import { withAuth } from "@/server/auth/withAuth";
import { Employee, Workspace } from "@/server/models";
import { ok } from "@/server/utils/apiResponse";
import { UnauthorizedError } from "@/server/utils/errors";

export const GET = withAuth(async (_req, _context, auth) => {
  const [employee, workspace] = await Promise.all([
    Employee.findOne({
      _id: auth.employeeId,
      workspaceId: auth.workspaceId,
      isArchived: false,
    }),
    Workspace.findById(auth.workspaceId),
  ]);

  if (!employee || !workspace) {
    throw new UnauthorizedError(
      "Session workspace or employee not found",
      "SESSION_REVOKED",
      true
    );
  }

  return ok({
    employee: serializeEmployee(employee),
    permissions: auth.permissions,
    workspace: serializeWorkspace(workspace),
  });
});
