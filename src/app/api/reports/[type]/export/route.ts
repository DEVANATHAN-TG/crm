import { NextResponse } from "next/server";
import { withAuth } from "@/server/auth/withAuth";
import { LeadStatus } from "@/server/models";
import {
  ReportFilters,
  ReportType,
  VALID_REPORT_TYPES,
} from "@/server/services/report.service";
import { ExportFormat, exportReport } from "@/server/services/reportExport.service";
import { ValidationError } from "@/server/utils/errors";
import { LEAD_STATUS_VALUES } from "@/server/validators/lead";

const VALID_FORMATS: readonly ExportFormat[] = ["csv", "xlsx", "pdf"];

export const GET = withAuth<{ type: string }>(async (req, context, auth) => {
  const { type } = await context.params;
  if (!VALID_REPORT_TYPES.includes(type as ReportType)) {
    throw new ValidationError(`Invalid report type: ${type}`);
  }

  const searchParams = req.nextUrl.searchParams;
  const formatParam = searchParams.get("format")?.trim() ?? "csv";
  if (!VALID_FORMATS.includes(formatParam as ExportFormat)) {
    throw new ValidationError("format must be csv, xlsx, or pdf");
  }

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

  const { buffer, contentType, filename } = await exportReport(
    auth,
    type as ReportType,
    formatParam as ExportFormat,
    filters
  );

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
});
