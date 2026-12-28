import { withAuth } from "@/server/auth/withAuth";
import { linkIssueToCapa } from "@/server/services/issue.service";
import { ok } from "@/server/utils/apiResponse";
import { linkCapaSchema } from "@/server/validators/capa";

export const POST = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const { capaId } = linkCapaSchema.parse(body);

  const result = await linkIssueToCapa(auth, id, capaId);
  return ok(result);
});
