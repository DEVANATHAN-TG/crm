import { withAuth } from "@/server/auth/withAuth";
import { restoreDeal } from "@/server/services/deal.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const restored = await restoreDeal(auth, id);
  return ok(restored);
});
