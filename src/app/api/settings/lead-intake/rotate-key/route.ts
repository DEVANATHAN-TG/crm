import { withAuth } from "@/server/auth/withAuth";
import { rotateLeadWebhookKey } from "@/server/services/settings.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth(async (_req, _context, auth) => {
  const result = await rotateLeadWebhookKey(auth);
  return ok(result);
});
