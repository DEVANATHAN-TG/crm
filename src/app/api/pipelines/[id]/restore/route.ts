import { withAuth } from "@/server/auth/withAuth";
import { restorePipeline } from "@/server/services/pipeline.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const restored = await restorePipeline(auth, id);
  return ok(restored);
});
