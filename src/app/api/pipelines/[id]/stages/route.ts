import { withAuth } from "@/server/auth/withAuth";
import { createPipelineStage } from "@/server/services/pipeline.service";
import { ok } from "@/server/utils/apiResponse";
import { createStageSchema } from "@/server/validators/pipeline";

export const POST = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = createStageSchema.parse(body);

  const stage = await createPipelineStage(auth, id, input);
  return ok(stage, 201);
});
