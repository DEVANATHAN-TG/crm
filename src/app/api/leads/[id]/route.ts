import { withAuth } from "@/server/auth/withAuth";
import { getLeadById, updateLead } from "@/server/services/lead.service";
import { ok } from "@/server/utils/apiResponse";
import { updateLeadSchema } from "@/server/validators/lead";

export const GET = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const result = await getLeadById(auth, id);
  return ok(result);
});

export const PATCH = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = updateLeadSchema.parse(body);

  const updated = await updateLead(auth, id, input);
  return ok(updated);
});
