import { ingestPublicLead } from "@/server/services/lead.service";
import { ok } from "@/server/utils/apiResponse";
import { apiHandler } from "@/server/utils/handler";
import { publicLeadSchema } from "@/server/validators/lead";

export const POST = apiHandler(async (req) => {
  const workspaceSlug = req.headers.get("x-workspace-slug");
  const apiKey = req.headers.get("x-api-key");
  const forwardedFor = req.headers.get("x-forwarded-for");
  const clientIp = forwardedFor ? forwardedFor.split(",")[0].trim() : "unknown";

  const body: unknown = await req.json();
  const input = publicLeadSchema.parse(body);

  const lead = await ingestPublicLead(workspaceSlug, apiKey, clientIp, input);
  return ok(lead, 201);
});
