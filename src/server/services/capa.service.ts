import { ClientSession, Types } from "mongoose";
import { AuthContext } from "@/server/auth/withAuth";
import {
  AuthAccount,
  Capa,
  CapaAction,
  CapaActionStatus,
  CapaActionType,
  CapaHistory,
  CapaRootCauseCategory,
  CapaStatus,
  Company,
  DEFAULT_SERVICE_TYPES,
  Employee,
  ICapaActionDocument,
  ICapaDocument,
  SupportIssue,
  SupportIssueCategory,
  SupportIssueSeverity,
  Workspace,
} from "@/server/models";
import {
  buildScopeFilter,
  getScopedRecordOrThrow,
  hasAction,
  requireAction,
} from "@/server/rbac";
import { createNotification } from "@/server/services/notification.service";
import { writeAuditLog } from "@/server/utils/audit";
import { parseDateRange } from "@/server/utils/dateRange";
import { buildDiff } from "@/server/utils/diff";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/server/utils/errors";
import { updateWithVersion } from "@/server/utils/optimisticUpdate";
import { PaginationParams } from "@/server/utils/pagination";
import { formatNumber, nextSequence } from "@/server/utils/sequence";
import { withTransaction } from "@/server/utils/transaction";
import {
  CreateCapaActionInput,
  CreateCapaInput,
  UpdateCapaActionInput,
  UpdateCapaInput,
} from "@/server/validators/capa";

const CAPA_SCOPE_FIELDS = {
  ownerField: "createdBy",
  assignedField: "ownerEmployeeId",
} as const;

const ALLOWED_CAPA_TRANSITIONS: Record<CapaStatus, CapaStatus[]> = {
  Open: ["RootCauseAnalysis", "Cancelled"],
  RootCauseAnalysis: ["ActionPlanned", "Cancelled"],
  ActionPlanned: ["InProgress", "Cancelled"],
  InProgress: ["Verification", "Cancelled"],
  Verification: ["Closed", "InProgress", "Cancelled"],
  Closed: ["Cancelled"],
  Cancelled: [],
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function assertValidObjectId(id: string, label = "ID"): void {
  if (!Types.ObjectId.isValid(id)) {
    throw new ValidationError(`Invalid ${label}`);
  }
}

async function getWorkspaceServiceTypes(workspaceId: string): Promise<string[]> {
  const ws = await Workspace.findById(workspaceId).select("serviceTypes").lean();
  return ws?.serviceTypes && ws.serviceTypes.length > 0
    ? ws.serviceTypes
    : [...DEFAULT_SERVICE_TYPES];
}

async function assertActiveEmployee(
  workspaceId: string,
  employeeId: string,
  label = "Employee",
  session?: ClientSession
): Promise<void> {
  const [emp, auth] = await Promise.all([
    Employee.findOne({ _id: employeeId, workspaceId, isArchived: false })
      .session(session ?? null)
      .lean(),
    AuthAccount.findOne({
      employeeId,
      workspaceId,
      accountStatus: "Active",
    })
      .session(session ?? null)
      .lean(),
  ]);
  if (!emp || !auth) {
    throw new ValidationError(
      `${label} must be an active employee in this workspace`
    );
  }
}

async function appendCapaHistory(
  input: {
    workspaceId: string | Types.ObjectId;
    capaId?: string | Types.ObjectId | null;
    issueId?: string | Types.ObjectId | null;
    eventType: string;
    previousValue?: unknown;
    newValue?: unknown;
    performedBy: string | Types.ObjectId;
  },
  session?: ClientSession
): Promise<void> {
  await CapaHistory.create(
    [
      {
        workspaceId: input.workspaceId,
        capaId: input.capaId ?? null,
        issueId: input.issueId ?? null,
        eventType: input.eventType,
        previousValue: input.previousValue ?? null,
        newValue: input.newValue ?? null,
        performedBy: input.performedBy,
      },
    ],
    session ? { session, ordered: true } : undefined
  );
}

export interface SerializedCapa {
  id: string;
  workspaceId: string;
  capaNumber: string;
  title: string;
  serviceType: string;
  category: SupportIssueCategory;
  problemStatement: string;
  rootCause?: string;
  rootCauseCategory?: CapaRootCauseCategory | null;
  severity: SupportIssueSeverity;
  status: CapaStatus;
  ownerEmployeeId: string;
  ownerName?: string;
  targetDate: string | null;
  effectivenessCheck: {
    dueAt: string | null;
    result: "Effective" | "NotEffective" | null;
    notes?: string;
    verifiedBy: string | null;
    verifiedAt: string | null;
  };
  recurrenceCount: number;
  closedAt: string | null;
  createdBy: string;
  isArchived: boolean;
  archivedAt: string | null;
  archivedBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  issueCount?: number;
  affectedCompanies?: number;
  openActions?: number;
  overdueActions?: number;
}

export interface SerializedCapaAction {
  id: string;
  workspaceId: string;
  capaId: string;
  actionType: CapaActionType;
  description: string;
  assignedEmployeeId: string;
  assignedEmployeeName?: string;
  dueAt: string;
  status: CapaActionStatus;
  completedAt: string | null;
  notes?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

function serializeCapa(
  doc: ICapaDocument,
  extra?: {
    ownerName?: string;
    issueCount?: number;
    affectedCompanies?: number;
    openActions?: number;
    overdueActions?: number;
  }
): SerializedCapa {
  return {
    id: doc._id.toString(),
    workspaceId: doc.workspaceId.toString(),
    capaNumber: doc.capaNumber,
    title: doc.title,
    serviceType: doc.serviceType,
    category: doc.category,
    problemStatement: doc.problemStatement,
    rootCause: doc.rootCause,
    rootCauseCategory: doc.rootCauseCategory ?? null,
    severity: doc.severity,
    status: doc.status,
    ownerEmployeeId: doc.ownerEmployeeId.toString(),
    ...(extra?.ownerName !== undefined ? { ownerName: extra.ownerName } : {}),
    targetDate: doc.targetDate ? doc.targetDate.toISOString() : null,
    effectivenessCheck: {
      dueAt: doc.effectivenessCheck?.dueAt
        ? doc.effectivenessCheck.dueAt.toISOString()
        : null,
      result: doc.effectivenessCheck?.result ?? null,
      notes: doc.effectivenessCheck?.notes,
      verifiedBy: doc.effectivenessCheck?.verifiedBy
        ? doc.effectivenessCheck.verifiedBy.toString()
        : null,
      verifiedAt: doc.effectivenessCheck?.verifiedAt
        ? doc.effectivenessCheck.verifiedAt.toISOString()
        : null,
    },
    recurrenceCount: doc.recurrenceCount,
    closedAt: doc.closedAt ? doc.closedAt.toISOString() : null,
    createdBy: doc.createdBy.toString(),
    isArchived: doc.isArchived,
    archivedAt: doc.archivedAt ? doc.archivedAt.toISOString() : null,
    archivedBy: doc.archivedBy ? doc.archivedBy.toString() : null,
    version: doc.version,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    ...(extra?.issueCount !== undefined ? { issueCount: extra.issueCount } : {}),
    ...(extra?.affectedCompanies !== undefined
      ? { affectedCompanies: extra.affectedCompanies }
      : {}),
    ...(extra?.openActions !== undefined ? { openActions: extra.openActions } : {}),
    ...(extra?.overdueActions !== undefined
      ? { overdueActions: extra.overdueActions }
      : {}),
  };
}

function serializeAction(
  doc: ICapaActionDocument,
  assignedEmployeeName?: string
): SerializedCapaAction {
  return {
    id: doc._id.toString(),
    workspaceId: doc.workspaceId.toString(),
    capaId: doc.capaId.toString(),
    actionType: doc.actionType,
    description: doc.description,
    assignedEmployeeId: doc.assignedEmployeeId.toString(),
    ...(assignedEmployeeName !== undefined ? { assignedEmployeeName } : {}),
    dueAt: doc.dueAt.toISOString(),
    status: doc.status,
    completedAt: doc.completedAt ? doc.completedAt.toISOString() : null,
    notes: doc.notes,
    version: doc.version,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

async function findScopedCapa(
  ctx: AuthContext,
  capaId: string
): Promise<ICapaDocument> {
  return getScopedRecordOrThrow(
    ctx,
    "Capa",
    Capa,
    capaId,
    CAPA_SCOPE_FIELDS,
    "CAPA"
  );
}

export async function listCapas(
  ctx: AuthContext,
  pagination: PaginationParams,
  filters: {
    status?: string;
    severity?: string;
    serviceType?: string;
    category?: string;
    ownerEmployeeId?: string;
    overdue?: boolean;
    isArchived?: boolean;
  }
): Promise<{ items: SerializedCapa[]; total: number }> {
  requireAction(ctx, "Capa", "View");

  const now = new Date();
  const scopeFilter = await buildScopeFilter(ctx, "Capa", CAPA_SCOPE_FIELDS);
  const conditions: Record<string, unknown>[] = [
    scopeFilter,
    { isArchived: filters.isArchived ?? false },
  ];

  if (filters.status) conditions.push({ status: filters.status });
  if (filters.severity) conditions.push({ severity: filters.severity });
  if (filters.serviceType) conditions.push({ serviceType: filters.serviceType });
  if (filters.category) conditions.push({ category: filters.category });
  if (filters.ownerEmployeeId) {
    assertValidObjectId(filters.ownerEmployeeId, "ownerEmployeeId");
    conditions.push({
      ownerEmployeeId: new Types.ObjectId(filters.ownerEmployeeId),
    });
  }
  if (filters.overdue) {
    conditions.push({
      targetDate: { $lt: now },
      status: { $nin: ["Closed", "Cancelled"] },
    });
  }

  const query = conditions.length === 1 ? conditions[0] : { $and: conditions };

  const [docs, total] = await Promise.all([
    Capa.find(query)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit),
    Capa.countDocuments(query),
  ]);

  if (docs.length === 0) {
    return { items: [], total };
  }

  const wsId = new Types.ObjectId(ctx.workspaceId);
  const capaIds = docs.map((d) => d._id);
  const ownerIds = Array.from(
    new Set(docs.map((d) => d.ownerEmployeeId.toString()))
  ).map((id) => new Types.ObjectId(id));

  const [owners, issueAgg, actionAgg] = await Promise.all([
    Employee.find({ _id: { $in: ownerIds }, workspaceId: wsId })
      .select("_id fullName")
      .lean(),
    SupportIssue.aggregate<{
      _id: Types.ObjectId;
      issueCount: number;
      companies: Types.ObjectId[];
    }>([
      {
        $match: {
          workspaceId: wsId,
          capaId: { $in: capaIds },
          isArchived: false,
        },
      },
      {
        $group: {
          _id: "$capaId",
          issueCount: { $sum: 1 },
          companies: { $addToSet: "$companyId" },
        },
      },
    ]),
    CapaAction.aggregate<{
      _id: Types.ObjectId;
      openActions: number;
      overdueActions: number;
    }>([
      {
        $match: {
          workspaceId: wsId,
          capaId: { $in: capaIds },
          status: { $in: ["Pending", "InProgress"] },
        },
      },
      {
        $group: {
          _id: "$capaId",
          openActions: { $sum: 1 },
          overdueActions: {
            $sum: {
              $cond: [{ $lt: ["$dueAt", now] }, 1, 0],
            },
          },
        },
      },
    ]),
  ]);

  const ownerMap = new Map(owners.map((o) => [o._id.toString(), o.fullName]));
  const issueMap = new Map(
    issueAgg.map((row) => [
      row._id.toString(),
      { issueCount: row.issueCount, affectedCompanies: row.companies.length },
    ])
  );
  const actionMap = new Map(
    actionAgg.map((row) => [
      row._id.toString(),
      { openActions: row.openActions, overdueActions: row.overdueActions },
    ])
  );

  const items = docs.map((doc) => {
    const key = doc._id.toString();
    const issueStats = issueMap.get(key) ?? { issueCount: 0, affectedCompanies: 0 };
    const actionStats = actionMap.get(key) ?? { openActions: 0, overdueActions: 0 };
    return serializeCapa(doc, {
      ownerName: ownerMap.get(doc.ownerEmployeeId.toString()),
      issueCount: issueStats.issueCount,
      affectedCompanies: issueStats.affectedCompanies,
      openActions: actionStats.openActions,
      overdueActions: actionStats.overdueActions,
    });
  });

  return { items, total };
}

export async function createCapa(
  ctx: AuthContext,
  input: CreateCapaInput
): Promise<SerializedCapa> {
  requireAction(ctx, "Capa", "Create");

  const wsId = new Types.ObjectId(ctx.workspaceId);
  const ownerId = input.ownerEmployeeId ?? ctx.employeeId;
  if (input.ownerEmployeeId && input.ownerEmployeeId !== ctx.employeeId) {
    requireAction(ctx, "Capa", "Assign");
  }

  const allowedServiceTypes = await getWorkspaceServiceTypes(ctx.workspaceId);
  if (!allowedServiceTypes.includes(input.serviceType)) {
    throw new ValidationError(
      `serviceType must be one of the workspace service types: ${allowedServiceTypes.join(", ")}`
    );
  }

  await assertActiveEmployee(ctx.workspaceId, ownerId, "Owner employee");

  const uniqueIssueIds = Array.from(new Set(input.issueIds ?? []));

  const created = await withTransaction(async (session) => {
    if (uniqueIssueIds.length > 0) {
      const issues = await SupportIssue.find({
        _id: { $in: uniqueIssueIds.map((id) => new Types.ObjectId(id)) },
        workspaceId: wsId,
        isArchived: false,
      })
        .session(session)
        .lean();

      if (issues.length !== uniqueIssueIds.length) {
        throw new ValidationError(
          "One or more issues were not found or are archived in this workspace"
        );
      }

      for (const issue of issues) {
        if (issue.requestType !== "Issue") {
          throw new ConflictError(
            `${issue.issueNumber} is a Change Request; only Issues can be linked to a CAPA`,
            { issueId: issue._id.toString() },
            "NOT_AN_ISSUE"
          );
        }
        if (issue.category !== input.category) {
          throw new ConflictError(
            `Issue ${issue.issueNumber} has category '${issue.category}', expected '${input.category}'`,
            { issueId: issue._id.toString() },
            "CATEGORY_MISMATCH"
          );
        }
        if (issue.capaId) {
          throw new ConflictError(
            `Issue ${issue.issueNumber} is already linked to a CAPA`,
            { issueId: issue._id.toString(), capaId: issue.capaId.toString() },
            "ISSUE_ALREADY_LINKED"
          );
        }
      }
    }

    const seq = await nextSequence(ctx.workspaceId, "CAPA", session);
    const capaNumber = formatNumber("CAPA", seq);

    const [doc] = await Capa.create(
      [
        {
          workspaceId: wsId,
          capaNumber,
          title: input.title,
          serviceType: input.serviceType,
          category: input.category,
          problemStatement: input.problemStatement,
          severity: input.severity,
          status: "Open",
          ownerEmployeeId: new Types.ObjectId(ownerId),
          targetDate: input.targetDate ? new Date(input.targetDate) : null,
          effectivenessCheck: {},
          recurrenceCount: 0,
          createdBy: new Types.ObjectId(ctx.employeeId),
        },
      ],
      { session, ordered: true }
    );

    if (uniqueIssueIds.length > 0) {
      await SupportIssue.updateMany(
        {
          _id: { $in: uniqueIssueIds.map((id) => new Types.ObjectId(id)) },
          workspaceId: wsId,
        },
        {
          $set: { capaId: doc._id },
          $inc: { version: 1 },
        },
        { session }
      );
    }

    await appendCapaHistory(
      {
        workspaceId: wsId,
        capaId: doc._id,
        eventType: "CapaCreated",
        previousValue: null,
        newValue: {
          capaNumber: doc.capaNumber,
          title: doc.title,
          serviceType: doc.serviceType,
          category: doc.category,
          severity: doc.severity,
          ownerEmployeeId: ownerId,
          linkedIssueIds: uniqueIssueIds,
        },
        performedBy: new Types.ObjectId(ctx.employeeId),
      },
      session
    );

    await writeAuditLog(
      {
        ctx,
        action: "CAPA_CREATED",
        targetCollection: "capas",
        targetId: doc._id,
        previousValue: null,
        newValue: {
          capaNumber: doc.capaNumber,
          title: doc.title,
          serviceType: doc.serviceType,
          category: doc.category,
          linkedIssueCount: uniqueIssueIds.length,
        },
      },
      session
    );

    await createNotification(
      {
        workspaceId: wsId,
        recipientEmployeeId: doc.ownerEmployeeId,
        notificationType: "CapaUpdate",
        severity: doc.severity === "Critical" ? "Critical" : "Standard",
        title: `CAPA assigned: ${doc.capaNumber}`,
        message: `You are the owner of CAPA "${doc.title}" (${doc.serviceType} · ${doc.category}, ${doc.severity}).`,
        linkUrl: `/capa/capas/${doc._id.toString()}`,
      },
      session
    );

    return doc;
  });

  return serializeCapa(created, {
    issueCount: uniqueIssueIds.length,
  });
}

export async function getCapaDetail(ctx: AuthContext, capaId: string) {
  requireAction(ctx, "Capa", "View");
  const capa = await findScopedCapa(ctx, capaId);
  const wsId = new Types.ObjectId(ctx.workspaceId);

  const [owner, linkedIssues, actions, histories] = await Promise.all([
    Employee.findOne({ _id: capa.ownerEmployeeId, workspaceId: wsId })
      .select("_id fullName")
      .lean(),
    SupportIssue.find({
      workspaceId: wsId,
      capaId: capa._id,
      isArchived: false,
    })
      .sort({ reportedAt: -1 })
      .lean(),
    CapaAction.find({ workspaceId: wsId, capaId: capa._id }).sort({ dueAt: 1 }),
    CapaHistory.find({ workspaceId: wsId, capaId: capa._id })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean(),
  ]);

  const companyIds = Array.from(
    new Set(linkedIssues.map((i) => i.companyId.toString()))
  ).map((id) => new Types.ObjectId(id));
  const actionAssigneeIds = Array.from(
    new Set(actions.map((a) => a.assignedEmployeeId.toString()))
  ).map((id) => new Types.ObjectId(id));
  const historyActorIds = Array.from(
    new Set(histories.map((h) => h.performedBy.toString()))
  ).map((id) => new Types.ObjectId(id));

  const employeeIdsToFetch = Array.from(
    new Set([
      ...actionAssigneeIds.map((id) => id.toString()),
      ...historyActorIds.map((id) => id.toString()),
    ])
  ).map((id) => new Types.ObjectId(id));

  const [companies, employees] = await Promise.all([
    companyIds.length > 0
      ? Company.find({ _id: { $in: companyIds }, workspaceId: wsId })
          .select("_id companyName industry assignedEmployeeId")
          .lean()
      : Promise.resolve([]),
    employeeIdsToFetch.length > 0
      ? Employee.find({ _id: { $in: employeeIdsToFetch }, workspaceId: wsId })
          .select("_id fullName email")
          .lean()
      : Promise.resolve([]),
  ]);

  const companyMap = new Map(companies.map((c) => [c._id.toString(), c]));
  const empMap = new Map(employees.map((e) => [e._id.toString(), e]));

  const serializedActions = actions.map((a) =>
    serializeAction(a, empMap.get(a.assignedEmployeeId.toString())?.fullName)
  );

  const now = new Date();
  const openActions = actions.filter(
    (a) => a.status === "Pending" || a.status === "InProgress"
  ).length;
  const overdueActions = actions.filter(
    (a) =>
      (a.status === "Pending" || a.status === "InProgress") &&
      a.dueAt.getTime() < now.getTime()
  ).length;

  return {
    capa: serializeCapa(capa, {
      ownerName: owner?.fullName,
      issueCount: linkedIssues.length,
      affectedCompanies: companies.length,
      openActions,
      overdueActions,
    }),
    issues: linkedIssues.map((i) => ({
      id: i._id.toString(),
      issueNumber: i.issueNumber,
      title: i.title,
      serviceType: i.serviceType,
      severity: i.severity,
      status: i.status,
      category: i.category,
      companyId: i.companyId.toString(),
      companyName: companyMap.get(i.companyId.toString())?.companyName ?? "Unknown",
      reportedAt: i.reportedAt.toISOString(),
      resolvedAt: i.resolvedAt ? i.resolvedAt.toISOString() : null,
    })),
    affectedCompanies: companies.map((c) => ({
      id: c._id.toString(),
      companyName: c.companyName,
      industry: c.industry,
      issueCount: linkedIssues.filter(
        (i) => i.companyId.toString() === c._id.toString()
      ).length,
    })),
    actions: {
      Corrective: serializedActions.filter((a) => a.actionType === "Corrective"),
      Preventive: serializedActions.filter((a) => a.actionType === "Preventive"),
    },
    histories: histories.map((h) => ({
      id: h._id.toString(),
      eventType: h.eventType,
      issueId: h.issueId ? h.issueId.toString() : null,
      previousValue: h.previousValue ?? null,
      newValue: h.newValue ?? null,
      performedBy: h.performedBy.toString(),
      actorName: empMap.get(h.performedBy.toString())?.fullName ?? null,
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

export async function updateCapa(
  ctx: AuthContext,
  capaId: string,
  input: UpdateCapaInput
): Promise<SerializedCapa> {
  requireAction(ctx, "Capa", "Edit");
  const existing = await findScopedCapa(ctx, capaId);
  const wsId = new Types.ObjectId(ctx.workspaceId);

  if (input.serviceType !== undefined) {
    const allowedServiceTypes = await getWorkspaceServiceTypes(ctx.workspaceId);
    if (!allowedServiceTypes.includes(input.serviceType)) {
      throw new ValidationError(
        `serviceType must be one of the workspace service types: ${allowedServiceTypes.join(", ")}`
      );
    }
  }

  const prevOwner = existing.ownerEmployeeId.toString();
  const ownerChanged =
    input.ownerEmployeeId !== undefined && input.ownerEmployeeId !== prevOwner;

  if (ownerChanged && input.ownerEmployeeId) {
    requireAction(ctx, "Capa", "Assign");
    await assertActiveEmployee(ctx.workspaceId, input.ownerEmployeeId, "Owner employee");
  }

  const nextRootCause =
    input.rootCause !== undefined ? input.rootCause : existing.rootCause;
  const nextRootCauseCategory =
    input.rootCauseCategory !== undefined
      ? input.rootCauseCategory
      : existing.rootCauseCategory;

  const mergedEffectiveness: {
    dueAt: Date | null;
    result: "Effective" | "NotEffective" | null;
    notes?: string;
    verifiedBy: Types.ObjectId | null;
    verifiedAt: Date | null;
  } = {
    dueAt: existing.effectivenessCheck?.dueAt ?? null,
    result: existing.effectivenessCheck?.result ?? null,
    notes: existing.effectivenessCheck?.notes,
    verifiedBy: existing.effectivenessCheck?.verifiedBy ?? null,
    verifiedAt: existing.effectivenessCheck?.verifiedAt ?? null,
  };

  if (input.effectivenessCheck) {
    if (input.effectivenessCheck.dueAt !== undefined) {
      mergedEffectiveness.dueAt = input.effectivenessCheck.dueAt
        ? new Date(input.effectivenessCheck.dueAt)
        : null;
    }
    if (input.effectivenessCheck.result !== undefined) {
      mergedEffectiveness.result = input.effectivenessCheck.result ?? null;
    }
    if (input.effectivenessCheck.notes !== undefined) {
      mergedEffectiveness.notes = input.effectivenessCheck.notes ?? undefined;
    }
  }

  const updateFields: Record<string, unknown> = {};
  if (input.title !== undefined) updateFields.title = input.title;
  if (input.serviceType !== undefined) updateFields.serviceType = input.serviceType;
  if (input.category !== undefined) updateFields.category = input.category;
  if (input.problemStatement !== undefined) {
    updateFields.problemStatement = input.problemStatement;
  }
  if (input.rootCause !== undefined) {
    updateFields.rootCause = input.rootCause ?? undefined;
  }
  if (input.rootCauseCategory !== undefined) {
    updateFields.rootCauseCategory = input.rootCauseCategory ?? null;
  }
  if (input.severity !== undefined) updateFields.severity = input.severity;
  if (input.ownerEmployeeId !== undefined) {
    updateFields.ownerEmployeeId = new Types.ObjectId(input.ownerEmployeeId);
  }
  if (input.targetDate !== undefined) {
    updateFields.targetDate = input.targetDate ? new Date(input.targetDate) : null;
  }
  if (input.effectivenessCheck !== undefined) {
    updateFields.effectivenessCheck = mergedEffectiveness;
  }

  const statusChanged =
    input.status !== undefined && input.status !== existing.status;

  if (statusChanged && input.status) {
    const allowed = ALLOWED_CAPA_TRANSITIONS[existing.status] ?? [];
    if (!allowed.includes(input.status)) {
      throw new ValidationError(
        `Invalid CAPA status transition from '${existing.status}' to '${input.status}'`,
        { from: existing.status, to: input.status, allowedNext: allowed },
        "INVALID_STATUS_TRANSITION"
      );
    }

    if (input.status === "ActionPlanned") {
      if (!nextRootCause || !nextRootCause.trim() || !nextRootCauseCategory) {
        throw new ValidationError(
          "Moving to ActionPlanned requires both rootCause and rootCauseCategory",
          undefined,
          "ROOT_CAUSE_REQUIRED"
        );
      }

      const [correctiveCount, preventiveCount] = await Promise.all([
        CapaAction.countDocuments({
          workspaceId: wsId,
          capaId: existing._id,
          actionType: "Corrective",
          status: { $ne: "Cancelled" },
        }),
        CapaAction.countDocuments({
          workspaceId: wsId,
          capaId: existing._id,
          actionType: "Preventive",
          status: { $ne: "Cancelled" },
        }),
      ]);

      if (correctiveCount < 1 || preventiveCount < 1) {
        throw new ValidationError(
          "Moving to ActionPlanned requires at least 1 Corrective and 1 Preventive non-cancelled action",
          { correctiveCount, preventiveCount },
          "ACTIONS_REQUIRED"
        );
      }
    }

    if (input.status === "Verification") {
      const incompleteActions = await CapaAction.countDocuments({
        workspaceId: wsId,
        capaId: existing._id,
        status: { $nin: ["Done", "Cancelled"] },
      });
      if (incompleteActions > 0) {
        throw new ValidationError(
          `Cannot move to Verification while ${incompleteActions} non-cancelled action(s) are not Done`,
          { incompleteActions },
          "INCOMPLETE_ACTIONS"
        );
      }
      const verificationDays = input.verificationDays ?? 30;
      mergedEffectiveness.dueAt = new Date(
        Date.now() + verificationDays * MS_PER_DAY
      );
      updateFields.effectivenessCheck = mergedEffectiveness;
    }

    if (input.status === "Closed") {
      if (
        mergedEffectiveness.result !== "Effective" ||
        !mergedEffectiveness.notes ||
        !mergedEffectiveness.notes.trim()
      ) {
        throw new ValidationError(
          "Closing a CAPA requires effectivenessCheck.result = 'Effective' and effectivenessCheck.notes",
          undefined,
          "EFFECTIVENESS_CHECK_REQUIRED"
        );
      }
      const now = new Date();
      mergedEffectiveness.verifiedBy = new Types.ObjectId(ctx.employeeId);
      mergedEffectiveness.verifiedAt = now;
      updateFields.effectivenessCheck = mergedEffectiveness;
      updateFields.closedAt = now;
    }

    if (existing.status === "Verification" && input.status === "InProgress") {
      if (mergedEffectiveness.result !== "NotEffective") {
        throw new ValidationError(
          "Returning from Verification to InProgress requires effectivenessCheck.result = 'NotEffective'",
          undefined,
          "EFFECTIVENESS_RESULT_REQUIRED"
        );
      }
    }

    if (input.status === "Cancelled") {
      if (!input.reason || !input.reason.trim()) {
        throw new ValidationError(
          "A reason is required when cancelling a CAPA",
          undefined,
          "CANCEL_REASON_REQUIRED"
        );
      }
    }

    updateFields.status = input.status;
  }

  const updated = await withTransaction(async (session) => {
    const nextDoc = await updateWithVersion<ICapaDocument>(
      Capa,
      { _id: capaId, workspaceId: wsId },
      input.expectedVersion,
      updateFields,
      session
    );

    const diff = buildDiff(
      {
        title: existing.title,
        serviceType: existing.serviceType,
        category: existing.category,
        status: existing.status,
        severity: existing.severity,
        rootCause: existing.rootCause ?? null,
        rootCauseCategory: existing.rootCauseCategory ?? null,
        ownerEmployeeId: prevOwner,
      },
      {
        title: nextDoc.title,
        serviceType: nextDoc.serviceType,
        category: nextDoc.category,
        status: nextDoc.status,
        severity: nextDoc.severity,
        rootCause: nextDoc.rootCause ?? null,
        rootCauseCategory: nextDoc.rootCauseCategory ?? null,
        ownerEmployeeId: nextDoc.ownerEmployeeId.toString(),
      },
      [
        "title",
        "serviceType",
        "category",
        "status",
        "severity",
        "rootCause",
        "rootCauseCategory",
        "ownerEmployeeId",
      ]
    );

    await appendCapaHistory(
      {
        workspaceId: wsId,
        capaId: nextDoc._id,
        eventType: statusChanged ? "CapaStatusChanged" : "CapaUpdated",
        previousValue: diff.previousValue,
        newValue: {
          ...((diff.newValue as Record<string, unknown> | null) ?? {}),
          ...(input.status === "Cancelled" && input.reason
            ? { reason: input.reason }
            : {}),
        },
        performedBy: new Types.ObjectId(ctx.employeeId),
      },
      session
    );

    await writeAuditLog(
      {
        ctx,
        action: statusChanged ? "CAPA_STATUS_CHANGED" : "CAPA_UPDATED",
        targetCollection: "capas",
        targetId: nextDoc._id,
        previousValue: diff.previousValue,
        newValue: {
          ...((diff.newValue as Record<string, unknown> | null) ?? {}),
          ...(input.status === "Cancelled" && input.reason
            ? { reason: input.reason }
            : {}),
        },
      },
      session
    );

    if (statusChanged && nextDoc.status === "Closed") {
      const resolvedIssues = await SupportIssue.find({
        workspaceId: wsId,
        capaId: nextDoc._id,
        isArchived: false,
        status: "Resolved",
      }).session(session);

      for (const issue of resolvedIssues) {
        issue.status = "Closed";
        issue.version += 1;
        await issue.save({ session });

        await appendCapaHistory(
          {
            workspaceId: wsId,
            capaId: nextDoc._id,
            issueId: issue._id,
            eventType: "IssueAutoClosedByCapa",
            previousValue: { status: "Resolved" },
            newValue: { status: "Closed", capaNumber: nextDoc.capaNumber },
            performedBy: new Types.ObjectId(ctx.employeeId),
          },
          session
        );
      }

      const allLinkedIssues = await SupportIssue.find({
        workspaceId: wsId,
        capaId: nextDoc._id,
        isArchived: false,
      })
        .select("companyId")
        .session(session)
        .lean();

      const affectedCompanyIds = Array.from(
        new Set(allLinkedIssues.map((i) => i.companyId.toString()))
      ).map((id) => new Types.ObjectId(id));

      if (affectedCompanyIds.length > 0) {
        const companies = await Company.find({
          _id: { $in: affectedCompanyIds },
          workspaceId: wsId,
          assignedEmployeeId: { $ne: null },
        })
          .select("_id companyName assignedEmployeeId")
          .session(session)
          .lean();

        const recipientIds = new Set<string>();
        for (const company of companies) {
          const assigneeId = company.assignedEmployeeId?.toString();
          if (!assigneeId || recipientIds.has(assigneeId)) continue;
          recipientIds.add(assigneeId);

          await createNotification(
            {
              workspaceId: wsId,
              recipientEmployeeId: assigneeId,
              notificationType: "CapaUpdate",
              severity: "Standard",
              title: `Fix released: ${nextDoc.capaNumber}`,
              message: `CAPA "${nextDoc.title}" has been verified and closed. Fix released for affected client ${company.companyName}.`,
              linkUrl: `/capa/capas/${nextDoc._id.toString()}`,
            },
            session
          );
        }
      }
    }

    if (ownerChanged && nextDoc.ownerEmployeeId) {
      await createNotification(
        {
          workspaceId: wsId,
          recipientEmployeeId: nextDoc.ownerEmployeeId,
          notificationType: "CapaUpdate",
          severity: nextDoc.severity === "Critical" ? "Critical" : "Standard",
          title: `CAPA reassigned: ${nextDoc.capaNumber}`,
          message: `You are now the owner of CAPA "${nextDoc.title}".`,
          linkUrl: `/capa/capas/${nextDoc._id.toString()}`,
        },
        session
      );
    }

    return nextDoc;
  });

  return serializeCapa(updated);
}

export async function addCapaAction(
  ctx: AuthContext,
  capaId: string,
  input: CreateCapaActionInput
): Promise<SerializedCapaAction> {
  requireAction(ctx, "Capa", "Edit");
  const capa = await findScopedCapa(ctx, capaId);

  if (capa.status === "Closed" || capa.status === "Cancelled") {
    throw new ConflictError(
      `Cannot add actions to a ${capa.status} CAPA`,
      undefined,
      "CAPA_TERMINAL_STATE"
    );
  }

  await assertActiveEmployee(
    ctx.workspaceId,
    input.assignedEmployeeId,
    "Action assignee"
  );

  const wsId = new Types.ObjectId(ctx.workspaceId);

  const created = await withTransaction(async (session) => {
    const [action] = await CapaAction.create(
      [
        {
          workspaceId: wsId,
          capaId: capa._id,
          actionType: input.actionType,
          description: input.description,
          assignedEmployeeId: new Types.ObjectId(input.assignedEmployeeId),
          dueAt: new Date(input.dueAt),
          status: "Pending",
          notes: input.notes,
        },
      ],
      { session, ordered: true }
    );

    await appendCapaHistory(
      {
        workspaceId: wsId,
        capaId: capa._id,
        eventType: "ActionAdded",
        previousValue: null,
        newValue: {
          actionId: action._id.toString(),
          actionType: action.actionType,
          description: action.description,
          assignedEmployeeId: action.assignedEmployeeId.toString(),
          dueAt: action.dueAt.toISOString(),
        },
        performedBy: new Types.ObjectId(ctx.employeeId),
      },
      session
    );

    await writeAuditLog(
      {
        ctx,
        action: "CAPA_ACTION_ADDED",
        targetCollection: "capa_actions",
        targetId: action._id,
        previousValue: null,
        newValue: {
          capaId: capa._id.toString(),
          actionType: action.actionType,
          assignedEmployeeId: action.assignedEmployeeId.toString(),
        },
      },
      session
    );

    await createNotification(
      {
        workspaceId: wsId,
        recipientEmployeeId: action.assignedEmployeeId,
        notificationType: "CapaUpdate",
        severity: "Standard",
        title: `CAPA action assigned: ${capa.capaNumber}`,
        message: `You were assigned a ${action.actionType} action: "${action.description}".`,
        linkUrl: `/capa/capas/${capa._id.toString()}`,
      },
      session
    );

    return action;
  });

  return serializeAction(created);
}

export async function updateCapaAction(
  ctx: AuthContext,
  capaId: string,
  actionId: string,
  input: UpdateCapaActionInput
): Promise<SerializedCapaAction> {
  assertValidObjectId(capaId, "capaId");
  assertValidObjectId(actionId, "actionId");

  const wsId = new Types.ObjectId(ctx.workspaceId);
  const existing = await CapaAction.findOne({
    _id: actionId,
    capaId,
    workspaceId: wsId,
  });
  if (!existing) {
    throw new NotFoundError("CAPA action not found");
  }

  const isAssignee = existing.assignedEmployeeId.toString() === ctx.employeeId;
  const canEditCapa = hasAction(ctx.permissions, "Capa", "Edit");
  if (!isAssignee && !canEditCapa) {
    throw new ForbiddenError(
      "Only the action assignee or a user with Capa.Edit can update this action"
    );
  }

  const prevAssignee = existing.assignedEmployeeId.toString();
  const assigneeChanged =
    input.assignedEmployeeId !== undefined &&
    input.assignedEmployeeId !== prevAssignee;
  if (assigneeChanged && input.assignedEmployeeId) {
    await assertActiveEmployee(
      ctx.workspaceId,
      input.assignedEmployeeId,
      "Action assignee"
    );
  }

  const updateFields: Record<string, unknown> = {};
  if (input.actionType !== undefined) updateFields.actionType = input.actionType;
  if (input.description !== undefined) updateFields.description = input.description;
  if (input.assignedEmployeeId !== undefined) {
    updateFields.assignedEmployeeId = new Types.ObjectId(input.assignedEmployeeId);
  }
  if (input.dueAt !== undefined) updateFields.dueAt = new Date(input.dueAt);
  if (input.notes !== undefined) updateFields.notes = input.notes ?? undefined;
  if (input.status !== undefined) {
    updateFields.status = input.status;
    if (input.status === "Done") {
      updateFields.completedAt = new Date();
    } else if (existing.status === "Done") {
      updateFields.completedAt = null;
    }
  }

  const expectedVersion = input.expectedVersion ?? existing.version;

  const updated = await withTransaction(async (session) => {
    const nextDoc = await updateWithVersion<ICapaActionDocument>(
      CapaAction,
      { _id: actionId, capaId, workspaceId: wsId },
      expectedVersion,
      updateFields,
      session
    );

    await appendCapaHistory(
      {
        workspaceId: wsId,
        capaId: nextDoc.capaId,
        eventType:
          nextDoc.status !== existing.status
            ? "ActionStatusChanged"
            : "ActionUpdated",
        previousValue: {
          status: existing.status,
          description: existing.description,
          assignedEmployeeId: prevAssignee,
        },
        newValue: {
          actionId: nextDoc._id.toString(),
          status: nextDoc.status,
          description: nextDoc.description,
          assignedEmployeeId: nextDoc.assignedEmployeeId.toString(),
        },
        performedBy: new Types.ObjectId(ctx.employeeId),
      },
      session
    );

    await writeAuditLog(
      {
        ctx,
        action: "CAPA_ACTION_UPDATED",
        targetCollection: "capa_actions",
        targetId: nextDoc._id,
        previousValue: { status: existing.status },
        newValue: { status: nextDoc.status },
      },
      session
    );

    if (assigneeChanged && nextDoc.assignedEmployeeId) {
      await createNotification(
        {
          workspaceId: wsId,
          recipientEmployeeId: nextDoc.assignedEmployeeId,
          notificationType: "CapaUpdate",
          severity: "Standard",
          title: "CAPA action reassigned",
          message: `You were assigned a ${nextDoc.actionType} action: "${nextDoc.description}".`,
          linkUrl: `/capa/capas/${nextDoc.capaId.toString()}`,
        },
        session
      );
    }

    return nextDoc;
  });

  return serializeAction(updated);
}

export async function cancelCapaAction(
  ctx: AuthContext,
  capaId: string,
  actionId: string
): Promise<SerializedCapaAction> {
  return updateCapaAction(ctx, capaId, actionId, { status: "Cancelled" });
}

export async function getCapaAnalytics(
  ctx: AuthContext,
  params: {
    dateFrom?: string;
    dateTo?: string;
    serviceType?: string;
    category?: string;
  }
) {
  requireAction(ctx, "Capa", "View");

  const workspace = await Workspace.findById(ctx.workspaceId)
    .select("timeZone")
    .lean();
  const timeZone = workspace?.timeZone || "UTC";

  const { from, toExclusive, fromLabel, toLabel } = parseDateRange(
    { dateFrom: params.dateFrom, dateTo: params.dateTo },
    timeZone
  );

  const wsId = new Types.ObjectId(ctx.workspaceId);
  const now = new Date();

  const issueScope = await buildScopeFilter(ctx, "Capa", {
    ownerField: "createdBy",
    assignedField: "assignedEmployeeId",
  });
  const capaScope = await buildScopeFilter(ctx, "Capa", CAPA_SCOPE_FIELDS);

  const extraFilters: Record<string, unknown>[] = [];
  if (params.serviceType) extraFilters.push({ serviceType: params.serviceType });
  if (params.category) extraFilters.push({ category: params.category });

  const issueMatch = {
    $and: [
      issueScope,
      {
        requestType: "Issue",
        isArchived: false,
        reportedAt: { $gte: from, $lt: toExclusive },
      },
      ...extraFilters,
    ],
  };

  const capaMatch = {
    $and: [capaScope, { isArchived: false }, ...extraFilters],
  };

  const [
    openIssues,
    openCapas,
    resolvedIssuesForAvg,
    allCapasInScope,
    issuesByServiceTypeAgg,
    issuesByCategoryAgg,
    clientsAffectedByCategoryAgg,
    issuesByCompanyAgg,
    monthlyTrendAgg,
    openChangeRequests,
    billableChangeRequests,
    completedChangeRequests,
  ] = await Promise.all([
    SupportIssue.countDocuments({
      $and: [
        issueScope,
        {
          requestType: "Issue",
          isArchived: false,
          status: { $in: ["Open", "Triaged", "InProgress", "Reopened"] },
        },
        ...extraFilters,
      ],
    }),
    Capa.countDocuments({
      $and: [
        capaScope,
        { isArchived: false, status: { $nin: ["Closed", "Cancelled"] } },
        ...extraFilters,
      ],
    }),
    SupportIssue.find({
      $and: [issueMatch, { resolvedAt: { $ne: null } }],
    })
      .select("reportedAt resolvedAt")
      .lean(),
    Capa.find(capaMatch)
      .select("_id capaNumber title serviceType category status recurrenceCount")
      .lean(),
    SupportIssue.aggregate<{ _id: string; count: number }>([
      { $match: issueMatch },
      { $group: { _id: "$serviceType", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    SupportIssue.aggregate<{ _id: string; count: number }>([
      { $match: issueMatch },
      { $group: { _id: "$category", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    SupportIssue.aggregate<{ _id: string; companies: Types.ObjectId[] }>([
      { $match: issueMatch },
      { $group: { _id: "$category", companies: { $addToSet: "$companyId" } } },
    ]),
    SupportIssue.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: issueMatch },
      { $group: { _id: "$companyId", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]),
    SupportIssue.aggregate<{ _id: string; count: number }>([
      { $match: issueMatch },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m",
              date: "$reportedAt",
              timezone: timeZone,
            },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    SupportIssue.countDocuments({
      $and: [
        issueScope,
        {
          requestType: "ChangeRequest",
          isArchived: false,
          status: { $in: ["Submitted", "UnderReview", "Approved", "InProgress"] },
        },
      ],
    }),
    SupportIssue.countDocuments({
      $and: [
        issueScope,
        {
          requestType: "ChangeRequest",
          isArchived: false,
          billable: true,
        },
      ],
    }),
    SupportIssue.find({
      $and: [
        issueScope,
        {
          requestType: "ChangeRequest",
          isArchived: false,
          resolvedAt: { $ne: null },
        },
      ],
    })
      .select("reportedAt resolvedAt")
      .lean(),
  ]);

  const capaIds = allCapasInScope.map((c) => c._id);
  const [overdueActions, topCapaIssuesAgg] = await Promise.all([
    capaIds.length > 0
      ? CapaAction.countDocuments({
          workspaceId: wsId,
          capaId: { $in: capaIds },
          status: { $in: ["Pending", "InProgress"] },
          dueAt: { $lt: now },
        })
      : Promise.resolve(0),
    capaIds.length > 0
      ? SupportIssue.aggregate<{
          _id: Types.ObjectId;
          issueCount: number;
          companies: Types.ObjectId[];
        }>([
          {
            $match: {
              workspaceId: wsId,
              capaId: { $in: capaIds },
              isArchived: false,
            },
          },
          {
            $group: {
              _id: "$capaId",
              issueCount: { $sum: 1 },
              companies: { $addToSet: "$companyId" },
            },
          },
          { $sort: { issueCount: -1 } },
          { $limit: 10 },
        ])
      : Promise.resolve([]),
  ]);

  let avgResolutionHours = 0;
  if (resolvedIssuesForAvg.length > 0) {
    const totalMs = resolvedIssuesForAvg.reduce((sum, row) => {
      if (!row.resolvedAt) return sum;
      return sum + Math.max(0, row.resolvedAt.getTime() - row.reportedAt.getTime());
    }, 0);
    avgResolutionHours = Number(
      (totalMs / resolvedIssuesForAvg.length / (1000 * 60 * 60)).toFixed(2)
    );
  }

  const totalCapas = allCapasInScope.length;
  const recurredCapas = allCapasInScope.filter((c) => (c.recurrenceCount ?? 0) > 0).length;
  const recurrenceRatePct =
    totalCapas > 0 ? Number(((recurredCapas / totalCapas) * 100).toFixed(2)) : 0;

  const companyIdsNeeded = issuesByCompanyAgg.map((r) => r._id);
  const companies =
    companyIdsNeeded.length > 0
      ? await Company.find({ _id: { $in: companyIdsNeeded }, workspaceId: wsId })
          .select("_id companyName")
          .lean()
      : [];

  const companyMap = new Map(companies.map((c) => [c._id.toString(), c.companyName]));
  const capaMap = new Map(allCapasInScope.map((c) => [c._id.toString(), c]));

  let avgCrCompletionHours = 0;
  if (completedChangeRequests.length > 0) {
    const totalCrMs = completedChangeRequests.reduce((sum, row) => {
      if (!row.resolvedAt) return sum;
      return sum + Math.max(0, row.resolvedAt.getTime() - row.reportedAt.getTime());
    }, 0);
    avgCrCompletionHours = Number(
      (totalCrMs / completedChangeRequests.length / (1000 * 60 * 60)).toFixed(2)
    );
  }

  return {
    meta: {
      dateFrom: fromLabel,
      dateTo: toLabel,
      fromUtc: from.toISOString(),
      toExclusiveUtc: toExclusive.toISOString(),
      timeZone,
    },
    openIssues,
    openCapas,
    overdueActions,
    avgResolutionHours,
    recurrenceRatePct,
    changeRequestSummary: {
      openCount: openChangeRequests,
      avgCompletionHours: avgCrCompletionHours,
      billableCount: billableChangeRequests,
    },
    topRecurringProblems: topCapaIssuesAgg.map((row) => {
      const capa = capaMap.get(row._id.toString());
      return {
        capaId: row._id.toString(),
        capaNumber: capa?.capaNumber ?? "",
        title: capa?.title ?? "",
        status: capa?.status ?? "",
        serviceType: capa?.serviceType ?? "",
        category: capa?.category ?? "",
        issueCount: row.issueCount,
        affectedCompanies: row.companies.length,
        recurrenceCount: capa?.recurrenceCount ?? 0,
      };
    }),
    issuesByServiceType: issuesByServiceTypeAgg.map((r) => ({
      serviceType: r._id || "Unspecified",
      count: r.count,
    })),
    issuesByCategory: issuesByCategoryAgg.map((r) => ({
      category: r._id || "Other",
      count: r.count,
    })),
    clientsAffectedByCategory: clientsAffectedByCategoryAgg
      .map((r) => ({
        category: r._id || "Other",
        clientCount: r.companies.length,
      }))
      .sort((a, b) => b.clientCount - a.clientCount),
    issuesByCompany: issuesByCompanyAgg.map((r) => ({
      companyId: r._id.toString(),
      companyName: companyMap.get(r._id.toString()) ?? "Unknown",
      count: r.count,
    })),
    monthlyTrend: monthlyTrendAgg.map((r) => ({
      month: r._id,
      count: r.count,
    })),
  };
}
