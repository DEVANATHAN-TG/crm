import { withAuth } from "@/server/auth/withAuth";
import { createIssue, listIssues } from "@/server/services/issue.service";
import { ok } from "@/server/utils/apiResponse";
import { parsePagination } from "@/server/utils/pagination";
import { createIssueSchema } from "@/server/validators/capa";

export const GET = withAuth(async (req, _context, auth) => {
  const sp = req.nextUrl.searchParams;
  const pagination = parsePagination(sp);

  const hasCapaParam = sp.get("hasCapa");
  let hasCapa: boolean | undefined;
  if (hasCapaParam === "true") hasCapa = true;
  else if (hasCapaParam === "false") hasCapa = false;

  const isArchivedParam = sp.get("isArchived");
  let isArchived: boolean | undefined;
  if (isArchivedParam === "true") isArchived = true;
  else if (isArchivedParam === "false") isArchived = false;

  const { items, total } = await listIssues(auth, pagination, {
    serviceType: sp.get("serviceType")?.trim() || undefined,
    companyId: sp.get("companyId")?.trim() || undefined,
    dealId: sp.get("dealId")?.trim() || undefined,
    requestType: sp.get("requestType")?.trim() || undefined,
    status: sp.get("status")?.trim() || undefined,
    severity: sp.get("severity")?.trim() || undefined,
    priority: sp.get("priority")?.trim() || undefined,
    category: sp.get("category")?.trim() || undefined,
    changeType: sp.get("changeType")?.trim() || undefined,
    assignedEmployeeId: sp.get("assignedEmployeeId")?.trim() || undefined,
    hasCapa,
    isArchived,
    search: sp.get("search")?.trim() || undefined,
  });

  return ok(items, 200, {
    page: pagination.page,
    limit: pagination.limit,
    total,
    totalPages: Math.ceil(total / pagination.limit),
  });
});

export const POST = withAuth(async (req, _context, auth) => {
  const body: unknown = await req.json();
  const input = createIssueSchema.parse(body);

  const created = await createIssue(auth, input);
  return ok(created, 201);
});
