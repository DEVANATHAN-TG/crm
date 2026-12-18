import { withAuth } from "@/server/auth/withAuth";
import { archiveDeal } from "@/server/services/deal.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const archived = await archiveDeal(auth, id);
  return ok(archived);
});
