import { withAuth } from "@/server/auth/withAuth";
import { setEmployeeSupervisor } from "@/server/services/employee.service";
import { ok } from "@/server/utils/apiResponse";
import { setSupervisorSchema } from "@/server/validators/employee";

export const PUT = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = setSupervisorSchema.parse(body);

  const result = await setEmployeeSupervisor(auth, id, input.supervisorEmployeeId);
  return ok(result);
});
