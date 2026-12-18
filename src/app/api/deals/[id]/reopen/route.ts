import { withAuth } from "@/server/auth/withAuth";
import { reopenDeal } from "@/server/services/deal.service";
import { ok } from "@/server/utils/apiResponse";
import { reopenDealSchema } from "@/server/validators/deal";

export const POST = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = reopenDealSchema.parse(body);

  const deal = await reopenDeal(auth, id, input.dealStageId);
  return ok(deal);
});
