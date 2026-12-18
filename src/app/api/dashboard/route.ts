import { withAuth } from "@/server/auth/withAuth";
import { getDashboardData } from "@/server/services/dashboard.service";
import { VISIBILITY_SCOPE_ORDER, VisibilityScope } from "@/server/types/rbac";
import { ok } from "@/server/utils/apiResponse";
import { ValidationError } from "@/server/utils/errors";

export const GET = withAuth(async (req, _context, auth) => {
  const searchParams = req.nextUrl.searchParams;

  const dateFrom = searchParams.get("dateFrom")?.trim() || undefined;
  const dateTo = searchParams.get("dateTo")?.trim() || undefined;
  const viewScopeParam = searchParams.get("viewScope")?.trim() || undefined;
  const pipelineId = searchParams.get("pipelineId")?.trim() || undefined;
  const targetEmployeeId = searchParams.get("targetEmployeeId")?.trim() || undefined;

  let viewScope: VisibilityScope | undefined;
  if (viewScopeParam) {
    if (!VISIBILITY_SCOPE_ORDER.includes(viewScopeParam as VisibilityScope)) {
      throw new ValidationError("Invalid viewScope");
    }
    viewScope = viewScopeParam as VisibilityScope;
  }

  const data = await getDashboardData(auth, {
    dateFrom,
    dateTo,
    viewScope,
    pipelineId,
    targetEmployeeId,
  });

  return ok(data);
});
