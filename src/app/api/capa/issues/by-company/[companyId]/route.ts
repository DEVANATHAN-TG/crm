import { withAuth } from "@/server/auth/withAuth";
import { listIssuesByCompany } from "@/server/services/issue.service";
import { ok } from "@/server/utils/apiResponse";
import { parsePagination } from "@/server/utils/pagination";

export const GET = withAuth<{ companyId: string }>(
  async (req, context, auth) => {
    const { companyId } = await context.params;
    const pagination = parsePagination(req.nextUrl.searchParams);

    const { items, total, deliveredServices } = await listIssuesByCompany(
      auth,
      companyId,
      pagination
    );

    return ok(
      { issues: items, deliveredServices },
      200,
      {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages: Math.ceil(total / pagination.limit),
      }
    );
  }
);
