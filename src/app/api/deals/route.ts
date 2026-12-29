import { withAuth } from "@/server/auth/withAuth";
import { ClosureStatus } from "@/server/models";
import { createDeal, listDeals } from "@/server/services/deal.service";
import { ok } from "@/server/utils/apiResponse";
import { ValidationError } from "@/server/utils/errors";
import { parsePagination } from "@/server/utils/pagination";
import { createDealSchema } from "@/server/validators/deal";

const VALID_CLOSURE_STATUSES: readonly ClosureStatus[] = ["Open", "Won", "Lost"];

export const GET = withAuth(async (req, _context, auth) => {
  const searchParams = req.nextUrl.searchParams;
  const pagination = parsePagination(searchParams);

  const pipelineId = searchParams.get("pipelineId")?.trim() || undefined;
  const dealStageId = searchParams.get("dealStageId")?.trim() || undefined;
  const closureStatusParam = searchParams.get("closureStatus")?.trim();
  const assignedEmployeeId = searchParams.get("assignedEmployeeId")?.trim() || undefined;
  const companyId = searchParams.get("companyId")?.trim() || undefined;
  const search = searchParams.get("search")?.trim() || undefined;
  const isArchivedParam = searchParams.get("isArchived");
  const expectedClosingDate =
    searchParams.get("expectedClosingDate")?.trim() || undefined;
  const dateFrom = searchParams.get("dateFrom")?.trim() || undefined;
  const dateTo = searchParams.get("dateTo")?.trim() || undefined;

  let closureStatus: ClosureStatus | undefined;
  if (closureStatusParam) {
    if (!VALID_CLOSURE_STATUSES.includes(closureStatusParam as ClosureStatus)) {
      throw new ValidationError("Invalid closureStatus filter");
    }
    closureStatus = closureStatusParam as ClosureStatus;
  }

  let isArchived: boolean | undefined;
  if (isArchivedParam === "true") isArchived = true;
  else if (isArchivedParam === "false") isArchived = false;

  const { items, total } = await listDeals(auth, pagination, {
    pipelineId,
    dealStageId,
    closureStatus,
    assignedEmployeeId,
    companyId,
    search,
    isArchived,
    expectedClosingDate,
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

export const POST = withAuth(async (req, _context, auth) => {
  const body: unknown = await req.json();
  const input = createDealSchema.parse(body);

  const deal = await createDeal(auth, input);
  return ok(deal, 201);
});
