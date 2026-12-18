import { withAuth } from "@/server/auth/withAuth";
import { markNotificationRead } from "@/server/services/notificationApi.service";
import { ok } from "@/server/utils/apiResponse";

export const PATCH = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const updated = await markNotificationRead(auth, id);
  return ok(updated);
});
