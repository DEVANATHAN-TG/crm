import { withAuth } from "@/server/auth/withAuth";
import { applyEmployeePermissionPreset } from "@/server/services/employee.service";
import { ok } from "@/server/utils/apiResponse";
import { permissionPresetSchema } from "@/server/validators/employee";

export const POST = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = permissionPresetSchema.parse(body);

  const updated = await applyEmployeePermissionPreset(auth, id, input.preset);
  return ok(updated);
});
