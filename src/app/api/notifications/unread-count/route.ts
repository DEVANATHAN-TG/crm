import { withAuth } from "@/server/auth/withAuth";
import { getUnreadNotificationCount } from "@/server/services/notificationApi.service";
import { ok } from "@/server/utils/apiResponse";

export const GET = withAuth(async (_req, _context, auth) => {
  const result = await getUnreadNotificationCount(auth);
  return ok(result);
});
