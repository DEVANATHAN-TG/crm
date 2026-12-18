import { withAuth } from "@/server/auth/withAuth";
import { updatePipelineStage } from "@/server/services/pipeline.service";
import { ok } from "@/server/utils/apiResponse";
import { updateStageSchema } from "@/server/validators/pipeline";

export const PATCH = withAuth<{ id: string; stageId: string }>(
  async (req, context, auth) => {
    const { id, stageId } = await context.params;
    const body: unknown = await req.json();
    const input = updateStageSchema.parse(body);

    const updated = await updatePipelineStage(auth, id, stageId, input);
    return ok(updated);
  }
);
