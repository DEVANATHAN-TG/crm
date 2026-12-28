import { withAuth } from "@/server/auth/withAuth";
import { getCapaAnalytics } from "@/server/services/capa.service";
import { ok } from "@/server/utils/apiResponse";

export const GET = withAuth(async (req, _context, auth) => {
  const sp = req.nextUrl.searchParams;
  const data = await getCapaAnalytics(auth, {
    dateFrom: sp.get("dateFrom")?.trim() || undefined,
    dateTo: sp.get("dateTo")?.trim() || undefined,
    serviceType: sp.get("serviceType")?.trim() || undefined,
    category: sp.get("category")?.trim() || undefined,
  });

  return ok(data);
});
