import { withAuth } from "@/server/auth/withAuth";
import { archiveLead } from "@/server/services/lead.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const archived = await archiveLead(auth, id);
  return ok(archived);
});
