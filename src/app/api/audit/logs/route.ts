import { withAuth } from "@/server/auth/withAuth";
import { listAuditLogs } from "@/server/services/auditExplorer.service";
import { ok } from "@/server/utils/apiResponse";
import { parsePagination } from "@/server/utils/pagination";

export const GET = withAuth(async (req, _context, auth) => {
  const searchParams = req.nextUrl.searchParams;
  const pagination = parsePagination(searchParams);

  const actionCategory = searchParams.get("actionCategory")?.trim() || undefined;
  const actorId = searchParams.get("actorId")?.trim() || undefined;
  const dateFrom = searchParams.get("dateFrom")?.trim() || undefined;
  const dateTo = searchParams.get("dateTo")?.trim() || undefined;

  const { items, total } = await listAuditLogs(auth, pagination, {
    actionCategory,
    actorId,
    dateFrom,
    dateTo,
  });

  return ok(items, 200, {
    page: pagination.page,
    limit: pagination.limit,
    total,
    totalPages: Math.ceil(total / pagination.limit),
  });
});
