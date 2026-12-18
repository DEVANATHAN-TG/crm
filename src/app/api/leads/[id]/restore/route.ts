import { withAuth } from "@/server/auth/withAuth";
import { restoreLead } from "@/server/services/lead.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const restored = await restoreLead(auth, id);
  return ok(restored);
});
