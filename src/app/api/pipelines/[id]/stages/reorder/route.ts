import { withAuth } from "@/server/auth/withAuth";
import { reorderPipelineStages } from "@/server/services/pipeline.service";
import { ok } from "@/server/utils/apiResponse";
import { reorderStagesSchema } from "@/server/validators/pipeline";

export const PUT = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = reorderStagesSchema.parse(body);

  const stages = await reorderPipelineStages(auth, id, input.orderedStageIds);
  return ok(stages);
});
