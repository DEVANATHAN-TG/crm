import { withAuth } from "@/server/auth/withAuth";
import { LeadStatus } from "@/server/models";
import { createLead, listLeads } from "@/server/services/lead.service";
import { ok } from "@/server/utils/apiResponse";
import { ValidationError } from "@/server/utils/errors";
import { parsePagination } from "@/server/utils/pagination";
import { createLeadSchema, LEAD_STATUS_VALUES } from "@/server/validators/lead";

export const GET = withAuth(async (req, _context, auth) => {
  const searchParams = req.nextUrl.searchParams;
  const pagination = parsePagination(searchParams);

  const search = searchParams.get("search")?.trim() || undefined;
  const leadStatusParam = searchParams.get("leadStatus")?.trim();
  const leadSource = searchParams.get("leadSource")?.trim() || undefined;
  const assignedEmployeeId = searchParams.get("assignedEmployeeId")?.trim() || undefined;
  const isArchivedParam = searchParams.get("isArchived");
  const sort = searchParams.get("sort")?.trim() || undefined;

  let leadStatus: LeadStatus | undefined;
  if (leadStatusParam) {
    if (!LEAD_STATUS_VALUES.includes(leadStatusParam as LeadStatus)) {
      throw new ValidationError("Invalid leadStatus filter");
    }
    leadStatus = leadStatusParam as LeadStatus;
  }

  let isArchived: boolean | undefined;
  if (isArchivedParam === "true") isArchived = true;
  else if (isArchivedParam === "false") isArchived = false;

  const { items, total } = await listLeads(auth, pagination, {
    search,
    leadStatus,
    leadSource,
    assignedEmployeeId,
    isArchived,
    sort,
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
  const input = createLeadSchema.parse(body);

  const lead = await createLead(auth, input);
  return ok(lead, 201);
});
