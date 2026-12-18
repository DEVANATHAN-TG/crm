import { withAuth } from "@/server/auth/withAuth";
import { moveDealStage } from "@/server/services/deal.service";
import { ok } from "@/server/utils/apiResponse";
import { moveDealStageSchema } from "@/server/validators/deal";

export const POST = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = moveDealStageSchema.parse(body);

  const result = await moveDealStage(auth, id, input);
  return ok(result);
});
