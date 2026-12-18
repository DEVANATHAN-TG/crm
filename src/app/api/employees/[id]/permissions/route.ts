import { withAuth } from "@/server/auth/withAuth";
import {
  getEmployeePermissions,
  updateEmployeePermissions,
} from "@/server/services/employee.service";
import { ModuleKey, ModulePermissionRule } from "@/server/types/rbac";
import { ok } from "@/server/utils/apiResponse";
import { updatePermissionsSchema } from "@/server/validators/employee";

export const GET = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const permissions = await getEmployeePermissions(auth, id);
  return ok(permissions);
});

export const PUT = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = updatePermissionsSchema.parse(body);

  const updated = await updateEmployeePermissions(auth, id, {
    modulePermissions: input.modulePermissions as Record<ModuleKey, ModulePermissionRule>,
    specialAuthorities: input.specialAuthorities,
  });
  return ok(updated);
});
