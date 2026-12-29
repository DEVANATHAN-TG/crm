import { Model, Types } from "mongoose";
import { AuthContext } from "@/server/auth/withAuth";
import { AuthAccount, Employee } from "@/server/models";
import { getDirectReportIds, getSubordinateIds } from "@/server/rbac/hierarchy";
import { getScope } from "@/server/rbac/permissions";
import {
  ModuleKey,
  VISIBILITY_SCOPE_ORDER,
  VisibilityScope,
} from "@/server/types/rbac";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/utils/errors";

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

/**
 * Loads a single record by ID within the caller's workspace and visibility scope.
 * Uses `$and` so `_id` in `scopeFilter` (e.g. Employees) is never overwritten.
 * - Non-existent or cross-workspace ID -> 404 NotFoundError
 * - Out-of-scope ID -> 403 ForbiddenError (`FORBIDDEN_SCOPE`)
 */
export async function getScopedRecordOrThrow<T>(
  ctx: AuthContext,
  module: ModuleKey,
  model: Model<T>,
  id: string,
  fields: ScopeFields = { ownerField: "createdBy", assignedField: "assignedEmployeeId" },
  resourceLabel = "Record"
): Promise<T> {
  if (!Types.ObjectId.isValid(id)) {
    throw new ValidationError(`Invalid ${resourceLabel.toLowerCase()} ID`);
  }

  const objectId = new Types.ObjectId(id);
  const workspaceObjId = toObjectId(ctx.workspaceId);

  const exists = await model
    .findOne({ _id: objectId, workspaceId: workspaceObjId })
    .select("_id")
    .lean();
  if (!exists) {
    throw new NotFoundError(`${resourceLabel} not found`);
  }

  const scopeFilter = await buildScopeFilter(ctx, module, fields);
  const scoped = await model.findOne({
    $and: [scopeFilter, { _id: objectId }],
  });
  if (!scoped) {
    throw new ForbiddenError(
      `You do not have permission to access this ${resourceLabel.toLowerCase()}`,
      "FORBIDDEN_SCOPE"
    );
  }

  return scoped;
}

/**
 * Pure helper computing allowed employee IDs for a given visibility scope.
 */
export function resolveAllowedEmployeeIdsForScope(
  scope: VisibilityScope,
  callerId: string,
  directReportIds: string[],
  subordinateIds: string[],
  allActiveEmployeeIds: string[]
): string[] {
  if (scope === "DirectReports") {
    return Array.from(new Set([callerId, ...directReportIds]));
  }
  if (scope === "SubordinateHierarchy") {
    return Array.from(new Set([callerId, ...subordinateIds]));
  }
  if (scope === "AllWorkspaceRecords") {
    return Array.from(new Set(allActiveEmployeeIds));
  }
  return [callerId];
}

/**
 * Returns the Active, non-archived employee IDs visible to `ctx` under `module`'s scope.
 * - OwnRecords / AssignedRecords -> [caller]
 * - DirectReports -> caller + direct reports
 * - SubordinateHierarchy -> caller + all subordinates (BFS, acyclic)
 * - AllWorkspaceRecords -> all active, non-archived workspace employees
 */
export async function getAllowedEmployeeIds(
  ctx: AuthContext,
  module: ModuleKey,
  overrideScope?: VisibilityScope
): Promise<string[]> {
  const scope = overrideScope ?? getScope(ctx.permissions, module);

  const activeAccounts = await AuthAccount.find({
    workspaceId: ctx.workspaceId,
    accountStatus: "Active",
  })
    .select("employeeId")
    .lean();
  const activeIdSet = new Set(activeAccounts.map((a) => a.employeeId.toString()));

  if (scope === "AllWorkspaceRecords") {
    const emps = await Employee.find({
      workspaceId: ctx.workspaceId,
      isArchived: false,
    })
      .select("_id")
      .lean();
    return emps
      .map((e) => e._id.toString())
      .filter((id) => activeIdSet.has(id));
  }

  let candidateIds: string[] = [ctx.employeeId];
  if (scope === "DirectReports") {
    const directIds = await getDirectReportIds(ctx.workspaceId, ctx.employeeId);
    candidateIds = Array.from(new Set([ctx.employeeId, ...directIds]));
  } else if (scope === "SubordinateHierarchy") {
    const subIds = await getSubordinateIds(ctx.workspaceId, ctx.employeeId);
    candidateIds = Array.from(new Set([ctx.employeeId, ...subIds]));
  }

  const nonArchived = await Employee.find({
    _id: { $in: candidateIds },
    workspaceId: ctx.workspaceId,
    isArchived: false,
  })
    .select("_id")
    .lean();

  const result = nonArchived
    .map((e) => e._id.toString())
    .filter((id) => activeIdSet.has(id));

  // Always include caller even if auth lookup races
  if (!result.includes(ctx.employeeId)) {
    result.unshift(ctx.employeeId);
  }
  return result;
}

/**
 * Validates that an employee filter ID is inside the caller's allowed set for `module`.
 * Throws 400 INVALID_FILTER when invalid or outside scope.
 */
export async function assertAllowedEmployeeFilter(
  ctx: AuthContext,
  module: ModuleKey,
  employeeId?: string | null,
  overrideScope?: VisibilityScope
): Promise<string[]> {
  const allowedIds = await getAllowedEmployeeIds(ctx, module, overrideScope);
  if (employeeId) {
    if (!Types.ObjectId.isValid(employeeId)) {
      throw new ValidationError("Selected employee is not available", undefined, "INVALID_FILTER");
    }
    if (!allowedIds.includes(employeeId)) {
      throw new ValidationError(
        "Selected employee is not available",
        undefined,
        "INVALID_FILTER"
      );
    }
  }
  return allowedIds;
}
