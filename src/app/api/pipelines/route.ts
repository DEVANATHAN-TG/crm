import { withAuth } from "@/server/auth/withAuth";
import { createPipeline, listPipelines } from "@/server/services/pipeline.service";
import { ok } from "@/server/utils/apiResponse";
import { createPipelineSchema } from "@/server/validators/pipeline";

export const GET = withAuth(async (_req, _context, auth) => {
  const pipelines = await listPipelines(auth);
  return ok(pipelines);
});

export const POST = withAuth(async (req, _context, auth) => {
  const body: unknown = await req.json();
  const input = createPipelineSchema.parse(body);

  const result = await createPipeline(auth, input.pipelineName);
  return ok(result, 201);
});
