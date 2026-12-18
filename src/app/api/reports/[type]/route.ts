import { withAuth } from "@/server/auth/withAuth";
import { LeadStatus } from "@/server/models";
import {
  generateReport,
  ReportFilters,
  ReportType,
  VALID_REPORT_TYPES,
} from "@/server/services/report.service";
import { ok } from "@/server/utils/apiResponse";
import { ValidationError } from "@/server/utils/errors";
import { parsePagination } from "@/server/utils/pagination";
import { LEAD_STATUS_VALUES } from "@/server/validators/lead";

export const GET = withAuth<{ type: string }>(async (req, context, auth) => {
  const { type } = await context.params;
  if (!VALID_REPORT_TYPES.includes(type as ReportType)) {
    throw new ValidationError(`Invalid report type: ${type}`);
  }

  const searchParams = req.nextUrl.searchParams;
  const pagination = parsePagination(searchParams);

  const leadStatusParam = searchParams.get("leadStatus")?.trim();
  let leadStatus: LeadStatus | undefined;
  if (leadStatusParam) {
    if (!LEAD_STATUS_VALUES.includes(leadStatusParam as LeadStatus)) {
      throw new ValidationError("Invalid leadStatus filter");
    }
    leadStatus = leadStatusParam as LeadStatus;
  }

  const filters: ReportFilters = {
    dateFrom: searchParams.get("dateFrom")?.trim() || undefined,
    dateTo: searchParams.get("dateTo")?.trim() || undefined,
    employeeId: searchParams.get("employeeId")?.trim() || undefined,
    leadSource: searchParams.get("leadSource")?.trim() || undefined,
    leadStatus,
    dealStageId: searchParams.get("dealStageId")?.trim() || undefined,
    service: searchParams.get("service")?.trim() || undefined,
  };

  const result = await generateReport(auth, type as ReportType, filters, pagination);

  return ok(
    {
      type: result.type,
      reportMeta: result.meta,
      summary: result.summary,
      rows: result.rows,
    },
    200,
    {
      page: pagination.page,
      limit: pagination.limit,
      total: result.total,
      totalPages: Math.ceil(result.total / pagination.limit),
    }
  );
});
