import { withAuth } from "@/server/auth/withAuth";
import { archivePipeline } from "@/server/services/pipeline.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const archived = await archivePipeline(auth, id);
  return ok(archived);
});
