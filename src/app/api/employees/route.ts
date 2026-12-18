import { withAuth } from "@/server/auth/withAuth";
import { AccountStatus } from "@/server/models";
import { createEmployee, listEmployees } from "@/server/services/employee.service";
import { ok } from "@/server/utils/apiResponse";
import { ValidationError } from "@/server/utils/errors";
import { parsePagination } from "@/server/utils/pagination";
import { createEmployeeSchema } from "@/server/validators/employee";

const VALID_STATUSES: readonly AccountStatus[] = ["Pending", "Active", "Deactivated"];

export const GET = withAuth(async (req, _context, auth) => {
  const searchParams = req.nextUrl.searchParams;
  const pagination = parsePagination(searchParams);

  const search = searchParams.get("search")?.trim() || undefined;
  const department = searchParams.get("department")?.trim() || undefined;
  const isArchivedParam = searchParams.get("isArchived");
  const accountStatusParam = searchParams.get("accountStatus")?.trim();

  let isArchived: boolean | undefined;
  if (isArchivedParam === "true") isArchived = true;
  else if (isArchivedParam === "false") isArchived = false;

  let accountStatus: AccountStatus | undefined;
  if (accountStatusParam) {
    if (!VALID_STATUSES.includes(accountStatusParam as AccountStatus)) {
      throw new ValidationError("Invalid accountStatus filter");
    }
    accountStatus = accountStatusParam as AccountStatus;
  }

  const { items, total } = await listEmployees(auth, pagination, {
    search,
    department,
    isArchived,
    accountStatus,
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
  const input = createEmployeeSchema.parse(body);

  const employee = await createEmployee(auth, input);
  return ok(employee, 201);
});
