import { Types } from "mongoose";
import { AuthContext } from "@/server/auth/withAuth";
import { getDirectReportIds, getSubordinateIds } from "@/server/rbac/hierarchy";
import { getScope } from "@/server/rbac/permissions";
import {
  ModuleKey,
  VISIBILITY_SCOPE_ORDER,
  VisibilityScope,
} from "@/server/types/rbac";
import { ForbiddenError } from "@/server/utils/errors";

export interface ScopeFields {
  ownerField?: string;
  assignedField?: string;
}

function toObjectId(id: string): Types.ObjectId | string {
  return Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : id;
}

function buildFieldMatch(
  ids: (Types.ObjectId | string)[],
  fields: ScopeFields,
  includeAssigned: boolean
): Record<string, unknown> {
  const ownerField = fields.ownerField;
  const assignedField = includeAssigned ? fields.assignedField : undefined;
  const matcher = ids.length === 1 ? ids[0] : { $in: ids };

  if (ownerField && assignedField && ownerField !== assignedField) {
    return {
      $or: [{ [ownerField]: matcher }, { [assignedField]: matcher }],
    };
  }

  const targetField = ownerField ?? assignedField ?? "ownerEmployeeId";
  return { [targetField]: matcher };
}

export async function buildScopeFilter(
  ctx: AuthContext,
  module: ModuleKey,
  fields: ScopeFields = { ownerField: "ownerEmployeeId", assignedField: "assignedEmployeeId" }
): Promise<Record<string, unknown>> {
  const workspaceFilter = { workspaceId: toObjectId(ctx.workspaceId) };
  const scope = getScope(ctx.permissions, module);

  if (scope === "AllWorkspaceRecords") {
    return workspaceFilter;
  }

  const selfId = toObjectId(ctx.employeeId);

  if (scope === "OwnRecords") {
    return {
      ...workspaceFilter,
      ...buildFieldMatch([selfId], fields, false),
    };
  }

  if (scope === "AssignedRecords") {
    return {
      ...workspaceFilter,
      ...buildFieldMatch([selfId], fields, true),
    };
  }

  if (scope === "DirectReports") {
    const directReportIds = await getDirectReportIds(ctx.workspaceId, ctx.employeeId);
    const allowedIds = [selfId, ...directReportIds.map(toObjectId)];
    return {
      ...workspaceFilter,
      ...buildFieldMatch(allowedIds, fields, true),
    };
  }

  if (scope === "SubordinateHierarchy") {
    const subordinateIds = await getSubordinateIds(ctx.workspaceId, ctx.employeeId);
    const allowedIds = [selfId, ...subordinateIds.map(toObjectId)];
    return {
      ...workspaceFilter,
      ...buildFieldMatch(allowedIds, fields, true),
    };
  }

  // Fallback to strictest scope
  return {
    ...workspaceFilter,
    ...buildFieldMatch([selfId], fields, false),
  };
}

export function clampScope(
  requested: VisibilityScope,
  maxAllowed: VisibilityScope
): VisibilityScope {
  const requestedIndex = VISIBILITY_SCOPE_ORDER.indexOf(requested);
  const maxIndex = VISIBILITY_SCOPE_ORDER.indexOf(maxAllowed);

  if (requestedIndex > maxIndex) {
    throw new ForbiddenError(
      `Requested view scope '${requested}' exceeds allowed scope '${maxAllowed}'`
    );
  }

  return requested;
}
