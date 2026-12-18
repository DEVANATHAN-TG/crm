import { withAuth } from "@/server/auth/withAuth";
import { convertLead } from "@/server/services/lead.service";
import { ok } from "@/server/utils/apiResponse";
import { convertLeadSchema } from "@/server/validators/lead";

export const POST = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = convertLeadSchema.parse(body);

  const result = await convertLead(auth, id, input);
  return ok(result);
});
