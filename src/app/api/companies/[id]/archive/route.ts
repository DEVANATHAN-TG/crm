import { withAuth } from "@/server/auth/withAuth";
import { archiveCompany } from "@/server/services/company.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const archived = await archiveCompany(auth, id);
  return ok(archived);
});
