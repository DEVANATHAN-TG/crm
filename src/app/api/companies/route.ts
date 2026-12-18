import { withAuth } from "@/server/auth/withAuth";
import { createCompany, listCompanies } from "@/server/services/company.service";
import { ok } from "@/server/utils/apiResponse";
import { parsePagination } from "@/server/utils/pagination";
import { createCompanySchema } from "@/server/validators/customer";

export const GET = withAuth(async (req, _context, auth) => {
  const searchParams = req.nextUrl.searchParams;
  const pagination = parsePagination(searchParams);

  const search = searchParams.get("search")?.trim() || undefined;
  const assignedEmployeeId = searchParams.get("assignedEmployeeId")?.trim() || undefined;
  const isArchivedParam = searchParams.get("isArchived");

  let isArchived: boolean | undefined;
  if (isArchivedParam === "true") isArchived = true;
  else if (isArchivedParam === "false") isArchived = false;

  const { items, total } = await listCompanies(auth, pagination, {
    search,
    assignedEmployeeId,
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
  const input = createCompanySchema.parse(body);

  const company = await createCompany(auth, input);
  return ok(company, 201);
});
