import { withAuth } from "@/server/auth/withAuth";
import { markAllNotificationsRead } from "@/server/services/notificationApi.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth(async (_req, _context, auth) => {
  const result = await markAllNotificationsRead(auth);
  return ok(result);
});
