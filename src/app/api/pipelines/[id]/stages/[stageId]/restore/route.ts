import { withAuth } from "@/server/auth/withAuth";
import { restorePipelineStage } from "@/server/services/pipeline.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth<{ id: string; stageId: string }>(
  async (_req, context, auth) => {
    const { id, stageId } = await context.params;
    const restored = await restorePipelineStage(auth, id, stageId);
    return ok(restored);
  }
);
