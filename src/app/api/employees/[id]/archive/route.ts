import { withAuth } from "@/server/auth/withAuth";
import { archiveEmployee } from "@/server/services/employee.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const archived = await archiveEmployee(auth, id);
  return ok(archived);
});
