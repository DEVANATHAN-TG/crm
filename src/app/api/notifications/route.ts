import { withAuth } from "@/server/auth/withAuth";
import { NotificationSeverity } from "@/server/models";
import { listNotifications } from "@/server/services/notificationApi.service";
import { ok } from "@/server/utils/apiResponse";
import { ValidationError } from "@/server/utils/errors";
import { parsePagination } from "@/server/utils/pagination";

const VALID_STATUS = ["all", "unread", "read"] as const;
const VALID_SEVERITY = ["all", "Critical", "Standard"] as const;

export const GET = withAuth(async (req, _context, auth) => {
  const searchParams = req.nextUrl.searchParams;
  const pagination = parsePagination(searchParams);

  const statusParam = searchParams.get("status")?.trim() ?? "all";
  const severityParam = searchParams.get("severity")?.trim() ?? "all";

  if (!VALID_STATUS.includes(statusParam as (typeof VALID_STATUS)[number])) {
    throw new ValidationError("status must be all, unread, or read");
  }
  if (!VALID_SEVERITY.includes(severityParam as (typeof VALID_SEVERITY)[number])) {
    throw new ValidationError("severity must be all, Critical, or Standard");
  }

  const { items, total, unreadCount } = await listNotifications(auth, pagination, {
    status: statusParam as "all" | "unread" | "read",
    severity: severityParam as "all" | NotificationSeverity,
  });

  return ok(items, 200, {
    page: pagination.page,
    limit: pagination.limit,
    total,
    totalPages: Math.ceil(total / pagination.limit),
    unreadCount,
  });
});
