import { withAuth } from "@/server/auth/withAuth";
import { createCapa, listCapas } from "@/server/services/capa.service";
import { ok } from "@/server/utils/apiResponse";
import { parsePagination } from "@/server/utils/pagination";
import { createCapaSchema } from "@/server/validators/capa";

export const GET = withAuth(async (req, _context, auth) => {
  const sp = req.nextUrl.searchParams;
  const pagination = parsePagination(sp);

  const overdueParam = sp.get("overdue");
  const isArchivedParam = sp.get("isArchived");

  let isArchived: boolean | undefined;
  if (isArchivedParam === "true") isArchived = true;
  else if (isArchivedParam === "false") isArchived = false;

  const { items, total } = await listCapas(auth, pagination, {
    status: sp.get("status")?.trim() || undefined,
    severity: sp.get("severity")?.trim() || undefined,
    serviceType: sp.get("serviceType")?.trim() || undefined,
    category: sp.get("category")?.trim() || undefined,
    ownerEmployeeId: sp.get("ownerEmployeeId")?.trim() || undefined,
    overdue: overdueParam === "true",
    isArchived,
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
  const input = createCapaSchema.parse(body);

  const created = await createCapa(auth, input);
  return ok(created, 201);
});
