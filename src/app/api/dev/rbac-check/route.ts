// TEMPORARY - DELETE later
import { withAuth } from "@/server/auth/withAuth";
import {
  buildScopeFilter,
  getDirectReportIds,
  getScope,
  getSubordinateIds,
  hasAction,
} from "@/server/rbac";
import {
  ALL_MODULES,
  ALLOWED_MODULE_ACTIONS,
  ActionPermission,
  ModuleKey,
} from "@/server/types/rbac";
import { ok } from "@/server/utils/apiResponse";
import { NotFoundError, ValidationError } from "@/server/utils/errors";

export const GET = withAuth(async (req, _context, auth) => {
  if (process.env.NODE_ENV === "production") {
    throw new NotFoundError("Not found");
  }

  const searchParams = req.nextUrl.searchParams;
  const moduleParam = searchParams.get("module") ?? "Leads";
  const actionParam = searchParams.get("action") ?? "View";

  if (!ALL_MODULES.includes(moduleParam as ModuleKey)) {
    throw new ValidationError(`Invalid module: ${moduleParam}`);
  }
  if (!ALLOWED_MODULE_ACTIONS.includes(actionParam as ActionPermission)) {
    throw new ValidationError(`Invalid action: ${actionParam}`);
  }

  const moduleKey = moduleParam as ModuleKey;
  const actionKey = actionParam as ActionPermission;

  const [filter, directReportIds, subordinateIds] = await Promise.all([
    buildScopeFilter(auth, moduleKey, {
      ownerField: "ownerEmployeeId",
      assignedField: "assignedEmployeeId",
    }),
    getDirectReportIds(auth.workspaceId, auth.employeeId),
    getSubordinateIds(auth.workspaceId, auth.employeeId),
  ]);

  return ok({
    module: moduleKey,
    action: actionKey,
    hasAction: hasAction(auth.permissions, moduleKey, actionKey),
    scope: getScope(auth.permissions, moduleKey),
    filter,
    directReportIds,
    subordinateIds,
  });
});
