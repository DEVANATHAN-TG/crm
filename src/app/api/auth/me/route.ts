import { serializeEmployee, serializeWorkspace } from "@/server/auth/serializers";
import { withAuth } from "@/server/auth/withAuth";
import { Employee, Workspace } from "@/server/models";
import { ok } from "@/server/utils/apiResponse";
import { NotFoundError } from "@/server/utils/errors";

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
    throw new NotFoundError("Session workspace or employee not found");
  }

  return ok({
    employee: serializeEmployee(employee),
    permissions: auth.permissions,
    workspace: serializeWorkspace(workspace),
  });
});
