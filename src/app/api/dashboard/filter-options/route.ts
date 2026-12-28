import { withAuth } from "@/server/auth/withAuth";
import { getDashboardFilterOptions } from "@/server/services/dashboard.service";
import { ok } from "@/server/utils/apiResponse";

export const GET = withAuth(async (_req, _context, auth) => {
  const options = await getDashboardFilterOptions(auth);
  return ok(options);
});
