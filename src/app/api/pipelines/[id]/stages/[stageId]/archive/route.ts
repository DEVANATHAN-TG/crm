import { withAuth } from "@/server/auth/withAuth";
import { archivePipelineStage } from "@/server/services/pipeline.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth<{ id: string; stageId: string }>(
  async (_req, context, auth) => {
    const { id, stageId } = await context.params;
    const archived = await archivePipelineStage(auth, id, stageId);
    return ok(archived);
  }
);
