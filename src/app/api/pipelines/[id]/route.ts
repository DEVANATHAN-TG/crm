import { withAuth } from "@/server/auth/withAuth";
import { updatePipeline } from "@/server/services/pipeline.service";
import { ok } from "@/server/utils/apiResponse";
import { updatePipelineSchema } from "@/server/validators/pipeline";

export const PATCH = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = updatePipelineSchema.parse(body);

  const updated = await updatePipeline(auth, id, input);
  return ok(updated);
});
