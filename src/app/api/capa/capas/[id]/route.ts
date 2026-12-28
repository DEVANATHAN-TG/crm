import { withAuth } from "@/server/auth/withAuth";
import { getCapaDetail, updateCapa } from "@/server/services/capa.service";
import { ok } from "@/server/utils/apiResponse";
import { updateCapaSchema } from "@/server/validators/capa";

export const GET = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const detail = await getCapaDetail(auth, id);
  return ok(detail);
});

export const PATCH = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = updateCapaSchema.parse(body);

  const updated = await updateCapa(auth, id, input);
  return ok(updated);
});
