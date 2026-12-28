import { withAuth } from "@/server/auth/withAuth";
import { addCapaAction } from "@/server/services/capa.service";
import { ok } from "@/server/utils/apiResponse";
import { createCapaActionSchema } from "@/server/validators/capa";

export const POST = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = createCapaActionSchema.parse(body);

  const action = await addCapaAction(auth, id, input);
  return ok(action, 201);
});
