import { withAuth } from "@/server/auth/withAuth";
import { getEmployeeById, updateEmployee } from "@/server/services/employee.service";
import { ok } from "@/server/utils/apiResponse";
import { updateEmployeeSchema } from "@/server/validators/employee";

export const GET = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const result = await getEmployeeById(auth, id);
  return ok(result);
});

export const PATCH = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = updateEmployeeSchema.parse(body);

  const updated = await updateEmployee(auth, id, input);
  return ok(updated);
});
