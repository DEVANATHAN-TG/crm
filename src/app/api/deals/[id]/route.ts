import { withAuth } from "@/server/auth/withAuth";
import { getDealById, updateDeal } from "@/server/services/deal.service";
import { ok } from "@/server/utils/apiResponse";
import { updateDealSchema } from "@/server/validators/deal";

export const GET = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const result = await getDealById(auth, id);
  return ok(result);
});

export const PATCH = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = updateDealSchema.parse(body);

  const updated = await updateDeal(auth, id, input);
  return ok(updated);
});
