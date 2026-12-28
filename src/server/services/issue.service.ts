import { ClientSession, Types } from "mongoose";
import { AuthContext } from "@/server/auth/withAuth";
import {
  AuthAccount,
  Capa,
  CapaHistory,
  ChangeRequestPriority,
  ChangeRequestType,
  Company,
  Contact,
  Deal,
  DEFAULT_SERVICE_TYPES,
  Employee,
  ISupportIssueDocument,
  SupportIssue,
  SupportIssueCategory,
  SupportIssueChannel,
  SupportIssueRequestType,
  SupportIssueSeverity,
  SupportIssueStatus,
  Workspace,
} from "@/server/models";
import {
  buildScopeFilter,
  getScopedRecordOrThrow,
  requireAction,
} from "@/server/rbac";
import { createNotification } from "@/server/services/notification.service";
import { writeAuditLog } from "@/server/utils/audit";
import { buildDiff } from "@/server/utils/diff";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/server/utils/errors";
import { updateWithVersion } from "@/server/utils/optimisticUpdate";
import { PaginationParams } from "@/server/utils/pagination";
import { formatNumber, nextSequence } from "@/server/utils/sequence";
import { withTransaction } from "@/server/utils/transaction";
import { CreateIssueInput, UpdateIssueInput } from "@/server/validators/capa";

const ISSUE_SCOPE_FIELDS = {
  ownerField: "createdBy",
  assignedField: "assignedEmployeeId",
} as const;

const COMPANY_SCOPE_FIELDS = {
  ownerField: "createdBy",
  assignedField: "assignedEmployeeId",
} as const;

const ISSUE_TRANSITIONS: Partial<Record<SupportIssueStatus, SupportIssueStatus[]>> = {
  Open: ["Triaged"],
  Triaged: ["InProgress"],
  InProgress: ["Resolved"],
  Resolved: ["Closed", "Reopened"],
  Closed: ["Reopened"],
  Reopened: ["InProgress"],
};

const CR_TRANSITIONS: Partial<Record<SupportIssueStatus, SupportIssueStatus[]>> = {
  Submitted: ["UnderReview"],
  UnderReview: ["Approved", "Rejected"],
  Approved: ["InProgress"],
  InProgress: ["Completed"],
  Completed: ["Closed"],
  Rejected: [],
  Closed: [],
};

const EFFECTIVENESS_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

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

async function assertActiveAssignee(
  workspaceId: string,
  employeeId: string,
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
      "Assigned employee must be an active employee in this workspace"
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

export interface SerializedIssue {
  id: string;
  workspaceId: string;
  issueNumber: string;
  title: string;
  description: string;
  companyId: string;
  companyName?: string;
  contactId: string | null;
  dealId: string | null;
  dealName?: string | null;
  serviceType: string;
  requestType: SupportIssueRequestType;
  category?: SupportIssueCategory | null;
  severity?: SupportIssueSeverity | null;
  affectedUrl?: string;
  occurredAt?: string | null;
  changeType?: ChangeRequestType | null;
  priority?: ChangeRequestPriority | null;
  neededByDate?: string | null;
  billable?: boolean;
  estimatedHours?: number | null;
  rejectionReason?: string;
  status: SupportIssueStatus;
  channel: SupportIssueChannel;
  assignedEmployeeId: string | null;
  capaId: string | null;
  capaNumber?: string | null;
  reportedAt: string;
  resolvedAt: string | null;
  resolutionNotes?: string;
  createdBy: string;
  isArchived: boolean;
  archivedAt: string | null;
  archivedBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

function serializeIssue(
  doc: ISupportIssueDocument,
  lookups?: {
    companyName?: string;
    dealName?: string | null;
    capaNumber?: string | null;
  }
): SerializedIssue {
  return {
    id: doc._id.toString(),
    workspaceId: doc.workspaceId.toString(),
    issueNumber: doc.issueNumber,
    title: doc.title,
    description: doc.description,
    companyId: doc.companyId.toString(),
    ...(lookups?.companyName !== undefined
      ? { companyName: lookups.companyName }
      : {}),
    contactId: doc.contactId ? doc.contactId.toString() : null,
    dealId: doc.dealId ? doc.dealId.toString() : null,
    ...(lookups?.dealName !== undefined ? { dealName: lookups.dealName } : {}),
    serviceType: doc.serviceType,
    requestType: doc.requestType,
    category: doc.category ?? null,
    severity: doc.severity ?? null,
    affectedUrl: doc.affectedUrl,
    occurredAt: doc.occurredAt ? doc.occurredAt.toISOString() : null,
    changeType: doc.changeType ?? null,
    priority: doc.priority ?? null,
    neededByDate: doc.neededByDate ? doc.neededByDate.toISOString() : null,
    billable: doc.billable ?? false,
    estimatedHours: doc.estimatedHours ?? null,
    rejectionReason: doc.rejectionReason,
    status: doc.status,
    channel: doc.channel,
    assignedEmployeeId: doc.assignedEmployeeId
      ? doc.assignedEmployeeId.toString()
      : null,
    capaId: doc.capaId ? doc.capaId.toString() : null,
    ...(lookups?.capaNumber !== undefined
      ? { capaNumber: lookups.capaNumber }
      : {}),
    reportedAt: doc.reportedAt.toISOString(),
    resolvedAt: doc.resolvedAt ? doc.resolvedAt.toISOString() : null,
    resolutionNotes: doc.resolutionNotes,
    createdBy: doc.createdBy.toString(),
    isArchived: doc.isArchived,
    archivedAt: doc.archivedAt ? doc.archivedAt.toISOString() : null,
    archivedBy: doc.archivedBy ? doc.archivedBy.toString() : null,
    version: doc.version,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

async function enrichIssues(
  workspaceId: string,
  docs: ISupportIssueDocument[]
): Promise<SerializedIssue[]> {
  if (docs.length === 0) return [];

  const wsId = new Types.ObjectId(workspaceId);
  const companyIds = Array.from(new Set(docs.map((d) => d.companyId.toString()))).map(
    (id) => new Types.ObjectId(id)
  );
  const dealIds = Array.from(
    new Set(docs.filter((d) => d.dealId).map((d) => d.dealId!.toString()))
  ).map((id) => new Types.ObjectId(id));
  const capaIds = Array.from(
    new Set(docs.filter((d) => d.capaId).map((d) => d.capaId!.toString()))
  ).map((id) => new Types.ObjectId(id));

  const [companies, deals, capas] = await Promise.all([
    Company.find({ _id: { $in: companyIds }, workspaceId: wsId })
      .select("_id companyName")
      .lean(),
    dealIds.length > 0
      ? Deal.find({ _id: { $in: dealIds }, workspaceId: wsId })
          .select("_id dealName")
          .lean()
      : Promise.resolve([]),
    capaIds.length > 0
      ? Capa.find({ _id: { $in: capaIds }, workspaceId: wsId })
          .select("_id capaNumber")
          .lean()
      : Promise.resolve([]),
  ]);

  const companyMap = new Map(companies.map((c) => [c._id.toString(), c.companyName]));
  const dealMap = new Map(deals.map((d) => [d._id.toString(), d.dealName]));
  const capaMap = new Map(capas.map((c) => [c._id.toString(), c.capaNumber]));

  return docs.map((doc) =>
    serializeIssue(doc, {
      companyName: companyMap.get(doc.companyId.toString()),
      dealName: doc.dealId ? dealMap.get(doc.dealId.toString()) ?? null : null,
      capaNumber: doc.capaId ? capaMap.get(doc.capaId.toString()) ?? null : null,
    })
  );
}

async function findScopedIssue(
  ctx: AuthContext,
  issueId: string
): Promise<ISupportIssueDocument> {
  return getScopedRecordOrThrow(
    ctx,
    "Capa",
    SupportIssue,
    issueId,
    ISSUE_SCOPE_FIELDS,
    "Request"
  );
}

export async function listIssues(
  ctx: AuthContext,
  pagination: PaginationParams,
  filters: {
    serviceType?: string;
    companyId?: string;
    dealId?: string;
    requestType?: string;
    status?: string;
    severity?: string;
    priority?: string;
    category?: string;
    changeType?: string;
    assignedEmployeeId?: string;
    hasCapa?: boolean;
    isArchived?: boolean;
    search?: string;
  }
): Promise<{ items: SerializedIssue[]; total: number }> {
  requireAction(ctx, "Capa", "View");

  const scopeFilter = await buildScopeFilter(ctx, "Capa", ISSUE_SCOPE_FIELDS);
  const conditions: Record<string, unknown>[] = [
    scopeFilter,
    { isArchived: filters.isArchived ?? false },
  ];

  if (filters.serviceType) conditions.push({ serviceType: filters.serviceType });
  if (filters.companyId) {
    assertValidObjectId(filters.companyId, "companyId");
    conditions.push({ companyId: new Types.ObjectId(filters.companyId) });
  }
  if (filters.dealId) {
    assertValidObjectId(filters.dealId, "dealId");
    conditions.push({ dealId: new Types.ObjectId(filters.dealId) });
  }
  if (filters.requestType) conditions.push({ requestType: filters.requestType });
  if (filters.status) conditions.push({ status: filters.status });
  if (filters.severity) conditions.push({ severity: filters.severity });
  if (filters.priority) conditions.push({ priority: filters.priority });
  if (filters.category) conditions.push({ category: filters.category });
  if (filters.changeType) conditions.push({ changeType: filters.changeType });
  if (filters.assignedEmployeeId) {
    assertValidObjectId(filters.assignedEmployeeId, "assignedEmployeeId");
    conditions.push({
      assignedEmployeeId: new Types.ObjectId(filters.assignedEmployeeId),
    });
  }
  if (filters.hasCapa === true) {
    conditions.push({ capaId: { $ne: null } });
  } else if (filters.hasCapa === false) {
    conditions.push({ capaId: null });
  }
  if (filters.search) {
    const regex = new RegExp(escapeRegex(filters.search), "i");
    conditions.push({
      $or: [
        { issueNumber: regex },
        { title: regex },
        { description: regex },
      ],
    });
  }

  const query = conditions.length === 1 ? conditions[0] : { $and: conditions };

  const [docs, total] = await Promise.all([
    SupportIssue.find(query)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit),
    SupportIssue.countDocuments(query),
  ]);

  const items = await enrichIssues(ctx.workspaceId, docs);
  return { items, total };
}

export async function getIssueById(
  ctx: AuthContext,
  issueId: string
): Promise<SerializedIssue> {
  requireAction(ctx, "Capa", "View");
  const doc = await findScopedIssue(ctx, issueId);
  const [enriched] = await enrichIssues(ctx.workspaceId, [doc]);
  return enriched;
}

export async function createIssue(
  ctx: AuthContext,
  input: CreateIssueInput
): Promise<SerializedIssue> {
  requireAction(ctx, "Capa", "Create");
  if (input.assignedEmployeeId) {
    requireAction(ctx, "Capa", "Assign");
  }

  const wsId = new Types.ObjectId(ctx.workspaceId);

  const [company, allowedServiceTypes] = await Promise.all([
    Company.findOne({
      _id: input.companyId,
      workspaceId: wsId,
      isArchived: false,
    }).lean(),
    getWorkspaceServiceTypes(ctx.workspaceId),
  ]);

  if (!company) {
    throw new ValidationError("Client company not found or archived in this workspace");
  }

  let dealName: string | null = null;
  let resolvedServiceType = input.serviceType?.trim() || "";

  if (input.dealId) {
    const deal = await Deal.findOne({
      _id: input.dealId,
      workspaceId: wsId,
      companyId: input.companyId,
      closureStatus: "Won",
      isArchived: false,
    })
      .select("_id dealName serviceProduct")
      .lean();
    if (!deal) {
      throw new ValidationError(
        "Delivered service deal must be a Won, non-archived deal of the selected client"
      );
    }
    dealName = deal.dealName;
    if (!resolvedServiceType && deal.serviceProduct) {
      const matched = allowedServiceTypes.find(
        (st) => st.toLowerCase() === deal.serviceProduct!.trim().toLowerCase()
      );
      if (matched) {
        resolvedServiceType = matched;
      }
    }
  }

  if (!resolvedServiceType || !allowedServiceTypes.includes(resolvedServiceType)) {
    throw new ValidationError(
      `serviceType is required and must be one of the workspace service types: ${allowedServiceTypes.join(", ")}`
    );
  }

  if (input.contactId) {
    const contact = await Contact.findOne({
      _id: input.contactId,
      workspaceId: wsId,
      companyId: input.companyId,
      isArchived: false,
    }).lean();
    if (!contact) {
      throw new ValidationError(
        "Contact not found, archived, or does not belong to the selected client"
      );
    }
  }

  if (input.assignedEmployeeId) {
    await assertActiveAssignee(ctx.workspaceId, input.assignedEmployeeId);
  }

  const reportedAt = input.reportedAt ? new Date(input.reportedAt) : new Date();
  const isIssue = input.requestType === "Issue";

  const created = await withTransaction(async (session) => {
    const counterKey = isIssue ? "ISS" : "CR";
    const seq = await nextSequence(ctx.workspaceId, counterKey, session);
    const issueNumber = formatNumber(counterKey, seq);

    const payload: Record<string, unknown> = {
      workspaceId: wsId,
      issueNumber,
      title: input.title,
      description: input.description,
      companyId: new Types.ObjectId(input.companyId),
      contactId: input.contactId ? new Types.ObjectId(input.contactId) : null,
      dealId: input.dealId ? new Types.ObjectId(input.dealId) : null,
      serviceType: resolvedServiceType,
      requestType: input.requestType,
      status: isIssue ? "Open" : "Submitted",
      channel: input.channel,
      assignedEmployeeId: input.assignedEmployeeId
        ? new Types.ObjectId(input.assignedEmployeeId)
        : null,
      capaId: null,
      reportedAt,
      createdBy: new Types.ObjectId(ctx.employeeId),
    };

    if (input.requestType === "Issue") {
      payload.category = input.category;
      payload.severity = input.severity;
      payload.affectedUrl = input.affectedUrl ?? undefined;
      payload.occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();
    } else {
      payload.changeType = input.changeType;
      payload.priority = input.priority;
      payload.neededByDate = input.neededByDate ? new Date(input.neededByDate) : null;
      payload.billable = input.billable ?? false;
      payload.estimatedHours = input.estimatedHours ?? null;
    }

    const [doc] = await SupportIssue.create([payload], { session, ordered: true });

    await appendCapaHistory(
      {
        workspaceId: wsId,
        issueId: doc._id,
        eventType: isIssue ? "IssueCreated" : "ChangeRequestCreated",
        previousValue: null,
        newValue: {
          issueNumber: doc.issueNumber,
          requestType: doc.requestType,
          title: doc.title,
          serviceType: doc.serviceType,
          status: doc.status,
          ...(isIssue
            ? { category: doc.category, severity: doc.severity }
            : { changeType: doc.changeType, priority: doc.priority }),
          assignedEmployeeId: doc.assignedEmployeeId?.toString() ?? null,
        },
        performedBy: new Types.ObjectId(ctx.employeeId),
      },
      session
    );

    await writeAuditLog(
      {
        ctx,
        action: isIssue ? "SUPPORT_ISSUE_CREATED" : "CHANGE_REQUEST_CREATED",
        targetCollection: "support_issues",
        targetId: doc._id,
        previousValue: null,
        newValue: {
          issueNumber: doc.issueNumber,
          requestType: doc.requestType,
          title: doc.title,
          companyId: doc.companyId.toString(),
          serviceType: doc.serviceType,
        },
      },
      session
    );

    if (doc.assignedEmployeeId) {
      await createNotification(
        {
          workspaceId: wsId,
          recipientEmployeeId: doc.assignedEmployeeId,
          notificationType: "CapaUpdate",
          severity: isIssue && doc.severity === "Critical" ? "Critical" : "Standard",
          title: `${isIssue ? "Issue" : "Change Request"} assigned: ${doc.issueNumber}`,
          message: `You have been assigned "${doc.title}" (${doc.serviceType}).`,
          linkUrl: `/capa/issues/${doc._id.toString()}`,
        },
        session
      );
    }

    return doc;
  });

  return serializeIssue(created, {
    companyName: company.companyName,
    dealName,
    capaNumber: null,
  });
}

export async function updateIssue(
  ctx: AuthContext,
  issueId: string,
  input: UpdateIssueInput
): Promise<SerializedIssue> {
  requireAction(ctx, "Capa", "Edit");
  const existing = await findScopedIssue(ctx, issueId);

  const wsId = new Types.ObjectId(ctx.workspaceId);
  const isIssue = existing.requestType === "Issue";

  if (input.contactId) {
    const contact = await Contact.findOne({
      _id: input.contactId,
      workspaceId: wsId,
      companyId: existing.companyId,
      isArchived: false,
    }).lean();
    if (!contact) {
      throw new ValidationError(
        "Contact not found, archived, or does not belong to the client"
      );
    }
  }

  if (input.dealId) {
    const deal = await Deal.findOne({
      _id: input.dealId,
      workspaceId: wsId,
      companyId: existing.companyId,
      closureStatus: "Won",
      isArchived: false,
    }).lean();
    if (!deal) {
      throw new ValidationError(
        "Delivered service deal must be a Won, non-archived deal of the client"
      );
    }
  }

  if (input.serviceType !== undefined) {
    const allowedServiceTypes = await getWorkspaceServiceTypes(ctx.workspaceId);
    if (!allowedServiceTypes.includes(input.serviceType)) {
      throw new ValidationError(
        `serviceType must be one of the workspace service types: ${allowedServiceTypes.join(", ")}`
      );
    }
  }

  const prevAssignee = existing.assignedEmployeeId?.toString() ?? null;
  const assigneeChanged =
    input.assignedEmployeeId !== undefined &&
    (input.assignedEmployeeId ?? null) !== prevAssignee;

  if (assigneeChanged) {
    requireAction(ctx, "Capa", "Assign");
    if (input.assignedEmployeeId) {
      await assertActiveAssignee(ctx.workspaceId, input.assignedEmployeeId);
    }
  }

  const updateFields: Record<string, unknown> = {};
  if (input.title !== undefined) updateFields.title = input.title;
  if (input.description !== undefined) updateFields.description = input.description;
  if (input.contactId !== undefined) {
    updateFields.contactId = input.contactId
      ? new Types.ObjectId(input.contactId)
      : null;
  }
  if (input.dealId !== undefined) {
    updateFields.dealId = input.dealId ? new Types.ObjectId(input.dealId) : null;
  }
  if (input.serviceType !== undefined) updateFields.serviceType = input.serviceType;
  if (input.channel !== undefined) updateFields.channel = input.channel;
  if (input.assignedEmployeeId !== undefined) {
    updateFields.assignedEmployeeId = input.assignedEmployeeId
      ? new Types.ObjectId(input.assignedEmployeeId)
      : null;
  }
  if (input.resolutionNotes !== undefined) {
    updateFields.resolutionNotes = input.resolutionNotes ?? undefined;
  }

  if (isIssue) {
    if (input.category !== undefined) updateFields.category = input.category;
    if (input.severity !== undefined) updateFields.severity = input.severity;
    if (input.affectedUrl !== undefined) {
      updateFields.affectedUrl = input.affectedUrl ?? undefined;
    }
    if (input.occurredAt !== undefined) {
      updateFields.occurredAt = input.occurredAt
        ? new Date(input.occurredAt)
        : null;
    }
  } else {
    if (input.changeType !== undefined) updateFields.changeType = input.changeType;
    if (input.priority !== undefined) updateFields.priority = input.priority;
    if (input.neededByDate !== undefined) {
      updateFields.neededByDate = input.neededByDate
        ? new Date(input.neededByDate)
        : null;
    }
    if (input.billable !== undefined) updateFields.billable = input.billable;
    if (input.estimatedHours !== undefined) {
      updateFields.estimatedHours = input.estimatedHours ?? null;
    }
    if (input.rejectionReason !== undefined) {
      updateFields.rejectionReason = input.rejectionReason ?? undefined;
    }
  }

  if (input.status !== undefined && input.status !== existing.status) {
    const map = isIssue ? ISSUE_TRANSITIONS : CR_TRANSITIONS;
    const allowedNext = map[existing.status] ?? [];
    if (!allowedNext.includes(input.status)) {
      throw new ValidationError(
        `Invalid status transition from '${existing.status}' to '${input.status}' for ${existing.requestType}`,
        { from: existing.status, to: input.status, allowedNext },
        "INVALID_STATUS_TRANSITION"
      );
    }

    if (isIssue && input.status === "Resolved") {
      const effectiveNotes =
        input.resolutionNotes !== undefined
          ? input.resolutionNotes
          : existing.resolutionNotes;
      if (!effectiveNotes || effectiveNotes.trim().length === 0) {
        throw new ValidationError(
          "resolutionNotes is required when marking an issue as Resolved",
          undefined,
          "RESOLUTION_NOTES_REQUIRED"
        );
      }
      updateFields.resolvedAt = new Date();
    } else if (!isIssue && input.status === "Completed") {
      updateFields.resolvedAt = new Date();
    } else if (!isIssue && input.status === "Rejected") {
      const effectiveReason =
        input.rejectionReason !== undefined
          ? input.rejectionReason
          : existing.rejectionReason;
      if (!effectiveReason || effectiveReason.trim().length === 0) {
        throw new ValidationError(
          "rejectionReason is required when rejecting a change request",
          undefined,
          "REJECTION_REASON_REQUIRED"
        );
      }
    } else if (isIssue && input.status === "Reopened") {
      updateFields.resolvedAt = null;
    }

    updateFields.status = input.status;
  }

  const updated = await withTransaction(async (session) => {
    const nextDoc = await updateWithVersion<ISupportIssueDocument>(
      SupportIssue,
      { _id: issueId, workspaceId: wsId },
      input.expectedVersion,
      updateFields,
      session
    );

    const diff = buildDiff(
      {
        title: existing.title,
        status: existing.status,
        serviceType: existing.serviceType,
        category: existing.category ?? null,
        severity: existing.severity ?? null,
        changeType: existing.changeType ?? null,
        priority: existing.priority ?? null,
        assignedEmployeeId: existing.assignedEmployeeId?.toString() ?? null,
      },
      {
        title: nextDoc.title,
        status: nextDoc.status,
        serviceType: nextDoc.serviceType,
        category: nextDoc.category ?? null,
        severity: nextDoc.severity ?? null,
        changeType: nextDoc.changeType ?? null,
        priority: nextDoc.priority ?? null,
        assignedEmployeeId: nextDoc.assignedEmployeeId?.toString() ?? null,
      },
      [
        "title",
        "status",
        "serviceType",
        "category",
        "severity",
        "changeType",
        "priority",
        "assignedEmployeeId",
      ]
    );

    await appendCapaHistory(
      {
        workspaceId: wsId,
        capaId: nextDoc.capaId ?? null,
        issueId: nextDoc._id,
        eventType:
          nextDoc.status !== existing.status
            ? isIssue
              ? "IssueStatusChanged"
              : "ChangeRequestStatusChanged"
            : isIssue
              ? "IssueUpdated"
              : "ChangeRequestUpdated",
        previousValue: diff.previousValue,
        newValue: diff.newValue,
        performedBy: new Types.ObjectId(ctx.employeeId),
      },
      session
    );

    await writeAuditLog(
      {
        ctx,
        action: isIssue ? "SUPPORT_ISSUE_UPDATED" : "CHANGE_REQUEST_UPDATED",
        targetCollection: "support_issues",
        targetId: nextDoc._id,
        previousValue: diff.previousValue,
        newValue: diff.newValue,
      },
      session
    );

    if (assigneeChanged && nextDoc.assignedEmployeeId) {
      await createNotification(
        {
          workspaceId: wsId,
          recipientEmployeeId: nextDoc.assignedEmployeeId,
          notificationType: "CapaUpdate",
          severity:
            isIssue && nextDoc.severity === "Critical" ? "Critical" : "Standard",
          title: `${isIssue ? "Issue" : "Change Request"} assigned: ${nextDoc.issueNumber}`,
          message: `You have been assigned "${nextDoc.title}".`,
          linkUrl: `/capa/issues/${nextDoc._id.toString()}`,
        },
        session
      );
    }

    return nextDoc;
  });

  const [enriched] = await enrichIssues(ctx.workspaceId, [updated]);
  return enriched;
}

export async function archiveIssue(
  ctx: AuthContext,
  issueId: string
): Promise<SerializedIssue> {
  requireAction(ctx, "Capa", "Delete");
  const existing = await findScopedIssue(ctx, issueId);

  if (existing.isArchived) {
    const [enriched] = await enrichIssues(ctx.workspaceId, [existing]);
    return enriched;
  }

  const wsId = new Types.ObjectId(ctx.workspaceId);
  const updated = await withTransaction(async (session) => {
    const nextDoc = await updateWithVersion<ISupportIssueDocument>(
      SupportIssue,
      { _id: issueId, workspaceId: wsId },
      existing.version,
      {
        isArchived: true,
        archivedAt: new Date(),
        archivedBy: new Types.ObjectId(ctx.employeeId),
      },
      session
    );

    await appendCapaHistory(
      {
        workspaceId: wsId,
        capaId: nextDoc.capaId ?? null,
        issueId: nextDoc._id,
        eventType: "IssueArchived",
        previousValue: { isArchived: false },
        newValue: { isArchived: true },
        performedBy: new Types.ObjectId(ctx.employeeId),
      },
      session
    );

    await writeAuditLog(
      {
        ctx,
        action: "SUPPORT_ISSUE_ARCHIVED",
        targetCollection: "support_issues",
        targetId: nextDoc._id,
        previousValue: { isArchived: false },
        newValue: { isArchived: true },
      },
      session
    );

    return nextDoc;
  });

  const [enriched] = await enrichIssues(ctx.workspaceId, [updated]);
  return enriched;
}

export async function restoreIssue(
  ctx: AuthContext,
  issueId: string
): Promise<SerializedIssue> {
  requireAction(ctx, "Capa", "Delete");
  const existing = await findScopedIssue(ctx, issueId);

  if (!existing.isArchived) {
    const [enriched] = await enrichIssues(ctx.workspaceId, [existing]);
    return enriched;
  }

  const wsId = new Types.ObjectId(ctx.workspaceId);
  const updated = await withTransaction(async (session) => {
    const nextDoc = await updateWithVersion<ISupportIssueDocument>(
      SupportIssue,
      { _id: issueId, workspaceId: wsId },
      existing.version,
      {
        isArchived: false,
        archivedAt: null,
        archivedBy: null,
      },
      session
    );

    await appendCapaHistory(
      {
        workspaceId: wsId,
        capaId: nextDoc.capaId ?? null,
        issueId: nextDoc._id,
        eventType: "IssueRestored",
        previousValue: { isArchived: true },
        newValue: { isArchived: false },
        performedBy: new Types.ObjectId(ctx.employeeId),
      },
      session
    );

    await writeAuditLog(
      {
        ctx,
        action: "SUPPORT_ISSUE_RESTORED",
        targetCollection: "support_issues",
        targetId: nextDoc._id,
        previousValue: { isArchived: true },
        newValue: { isArchived: false },
      },
      session
    );

    return nextDoc;
  });

  const [enriched] = await enrichIssues(ctx.workspaceId, [updated]);
  return enriched;
}

export async function findSimilarIssuesAndCapas(
  ctx: AuthContext,
  params: {
    serviceType?: string;
    category: SupportIssueCategory;
    title?: string;
    description?: string;
  }
) {
  requireAction(ctx, "Capa", "View");

  const combinedText = `${params.title ?? ""} ${params.description ?? ""}`.trim();
  if (!combinedText) {
    return { issues: [], capas: [] };
  }

  const wsId = new Types.ObjectId(ctx.workspaceId);
  const tokens = Array.from(
    new Set(
      combinedText
        .split(/\s+/)
        .map((t) => t.replace(/[^\w-]/g, "").trim())
        .filter((t) => t.length >= 3)
    )
  ).slice(0, 6);

  const capaQuery: Record<string, unknown> = {
    workspaceId: wsId,
    category: params.category,
    isArchived: false,
  };
  if (tokens.length > 0) {
    const tokenRegex = new RegExp(tokens.map(escapeRegex).join("|"), "i");
    capaQuery.$or = [
      { title: tokenRegex },
      { problemStatement: tokenRegex },
      { rootCause: tokenRegex },
    ];
  } else {
    const safeFull = new RegExp(escapeRegex(combinedText), "i");
    capaQuery.$or = [{ title: safeFull }, { problemStatement: safeFull }];
  }

  // Only requestType === "Issue" participates in CAPA similarity matching
  const [issueDocs, capaDocs] = await Promise.all([
    SupportIssue.find(
      {
        workspaceId: wsId,
        requestType: "Issue",
        category: params.category,
        isArchived: false,
        $text: { $search: combinedText },
      },
      { score: { $meta: "textScore" } }
    )
      .sort({ score: { $meta: "textScore" } })
      .limit(10),
    Capa.find(capaQuery).sort({ updatedAt: -1 }).limit(10).lean(),
  ]);

  const sortedIssues = [...issueDocs]
    .sort((a, b) => {
      const aSame = params.serviceType && a.serviceType === params.serviceType ? 0 : 1;
      const bSame = params.serviceType && b.serviceType === params.serviceType ? 0 : 1;
      return aSame - bSame;
    })
    .slice(0, 5);

  const sortedCapas = [...capaDocs].sort((a, b) => {
    const aSame = params.serviceType && a.serviceType === params.serviceType ? 0 : 1;
    const bSame = params.serviceType && b.serviceType === params.serviceType ? 0 : 1;
    return aSame - bSame;
  });

  const issues = await enrichIssues(ctx.workspaceId, sortedIssues);
  const capas = sortedCapas.map((c) => ({
    id: c._id.toString(),
    capaNumber: c.capaNumber,
    title: c.title,
    status: c.status,
    severity: c.severity,
    serviceType: c.serviceType,
    category: c.category,
    sameServiceType: params.serviceType
      ? c.serviceType === params.serviceType
      : true,
    recurrenceCount: c.recurrenceCount,
    closedAt: c.closedAt ? c.closedAt.toISOString() : null,
  }));

  return { issues, capas };
}

export async function linkIssueToCapa(
  ctx: AuthContext,
  issueId: string,
  capaId: string
): Promise<{
  issue: SerializedIssue;
  recurred: boolean;
  sameServiceType: boolean;
}> {
  requireAction(ctx, "Capa", "Edit");
  const issue = await findScopedIssue(ctx, issueId);

  if (issue.requestType !== "Issue") {
    throw new ConflictError(
      "Only Issues (not Change Requests) can be linked to a CAPA",
      undefined,
      "NOT_AN_ISSUE"
    );
  }

  const wsId = new Types.ObjectId(ctx.workspaceId);
  const capa = await Capa.findOne({
    _id: capaId,
    workspaceId: wsId,
    isArchived: false,
  });

  if (!capa) {
    throw new NotFoundError("CAPA not found");
  }

  if (capa.category !== issue.category) {
    throw new ConflictError(
      `Cannot link issue (${issue.category}) and CAPA (${capa.category}) with different categories`,
      { issueCategory: issue.category, capaCategory: capa.category },
      "CATEGORY_MISMATCH"
    );
  }

  if (capa.status === "Cancelled") {
    throw new ConflictError(
      "Cannot link an issue to a Cancelled CAPA",
      undefined,
      "CAPA_CANCELLED"
    );
  }

  const sameServiceType = capa.serviceType === issue.serviceType;
  const now = new Date();
  const inEffectivenessWindow =
    capa.status === "Closed" &&
    ((capa.effectivenessCheck?.dueAt != null &&
      capa.effectivenessCheck.dueAt.getTime() > now.getTime()) ||
      (capa.closedAt != null &&
        now.getTime() - capa.closedAt.getTime() <= EFFECTIVENESS_WINDOW_MS));

  const previousCapaId = issue.capaId?.toString() ?? null;

  const { updatedIssue, recurred } = await withTransaction(async (session) => {
    const nextIssue = await updateWithVersion<ISupportIssueDocument>(
      SupportIssue,
      { _id: issue._id, workspaceId: wsId },
      issue.version,
      { capaId: capa._id },
      session
    );

    if (inEffectivenessWindow) {
      const prevStatus = capa.status;
      const prevRecurrence = capa.recurrenceCount ?? 0;

      capa.recurrenceCount = prevRecurrence + 1;
      capa.status = "ActionPlanned";
      if (!capa.effectivenessCheck) {
        capa.effectivenessCheck = {};
      }
      capa.effectivenessCheck.result = "NotEffective";
      capa.version += 1;
      await capa.save({ session });

      await appendCapaHistory(
        {
          workspaceId: wsId,
          capaId: capa._id,
          issueId: nextIssue._id,
          eventType: "Recurred",
          previousValue: {
            status: prevStatus,
            recurrenceCount: prevRecurrence,
            effectivenessResult: null,
          },
          newValue: {
            status: "ActionPlanned",
            recurrenceCount: capa.recurrenceCount,
            effectivenessResult: "NotEffective",
            issueNumber: nextIssue.issueNumber,
          },
          performedBy: new Types.ObjectId(ctx.employeeId),
        },
        session
      );

      await createNotification(
        {
          workspaceId: wsId,
          recipientEmployeeId: capa.ownerEmployeeId,
          notificationType: "CapaUpdate",
          severity: "Critical",
          title: `CAPA recurred: ${capa.capaNumber}`,
          message: `Closed CAPA "${capa.title}" recurred via issue ${nextIssue.issueNumber} and was moved back to Action Planned.`,
          linkUrl: `/capa/capas/${capa._id.toString()}`,
        },
        session
      );
    }

    await appendCapaHistory(
      {
        workspaceId: wsId,
        capaId: capa._id,
        issueId: nextIssue._id,
        eventType: "IssueLinkedToCapa",
        previousValue: { capaId: previousCapaId },
        newValue: {
          capaId: capa._id.toString(),
          capaNumber: capa.capaNumber,
          sameServiceType,
        },
        performedBy: new Types.ObjectId(ctx.employeeId),
      },
      session
    );

    await writeAuditLog(
      {
        ctx,
        action: "SUPPORT_ISSUE_CAPA_LINKED",
        targetCollection: "support_issues",
        targetId: nextIssue._id,
        previousValue: { capaId: previousCapaId },
        newValue: {
          capaId: capa._id.toString(),
          capaNumber: capa.capaNumber,
          sameServiceType,
        },
      },
      session
    );

    return { updatedIssue: nextIssue, recurred: inEffectivenessWindow };
  });

  const [enriched] = await enrichIssues(ctx.workspaceId, [updatedIssue]);
  return { issue: enriched, recurred, sameServiceType };
}

export async function unlinkIssueFromCapa(
  ctx: AuthContext,
  issueId: string
): Promise<SerializedIssue> {
  requireAction(ctx, "Capa", "Edit");
  const issue = await findScopedIssue(ctx, issueId);

  if (!issue.capaId) {
    const [enriched] = await enrichIssues(ctx.workspaceId, [issue]);
    return enriched;
  }

  const wsId = new Types.ObjectId(ctx.workspaceId);
  const previousCapaId = issue.capaId;

  const updatedIssue = await withTransaction(async (session) => {
    const nextIssue = await updateWithVersion<ISupportIssueDocument>(
      SupportIssue,
      { _id: issue._id, workspaceId: wsId },
      issue.version,
      { capaId: null },
      session
    );

    await appendCapaHistory(
      {
        workspaceId: wsId,
        capaId: previousCapaId,
        issueId: nextIssue._id,
        eventType: "IssueUnlinkedFromCapa",
        previousValue: { capaId: previousCapaId.toString() },
        newValue: { capaId: null },
        performedBy: new Types.ObjectId(ctx.employeeId),
      },
      session
    );

    await writeAuditLog(
      {
        ctx,
        action: "SUPPORT_ISSUE_CAPA_UNLINKED",
        targetCollection: "support_issues",
        targetId: nextIssue._id,
        previousValue: { capaId: previousCapaId.toString() },
        newValue: { capaId: null },
      },
      session
    );

    return nextIssue;
  });

  const [enriched] = await enrichIssues(ctx.workspaceId, [updatedIssue]);
  return enriched;
}

export async function listIssuesByCompany(
  ctx: AuthContext,
  companyId: string,
  pagination: PaginationParams
): Promise<{
  items: SerializedIssue[];
  total: number;
  deliveredServices: Array<{
    id: string;
    dealName: string;
    serviceProduct: string;
    closedAt: string | null;
  }>;
}> {
  requireAction(ctx, "Customers", "View");
  requireAction(ctx, "Capa", "View");

  await getScopedRecordOrThrow(
    ctx,
    "Customers",
    Company,
    companyId,
    COMPANY_SCOPE_FIELDS,
    "Company"
  );

  const wsId = new Types.ObjectId(ctx.workspaceId);
  const companyObjId = new Types.ObjectId(companyId);
  const capaScopeFilter = await buildScopeFilter(ctx, "Capa", ISSUE_SCOPE_FIELDS);
  const query = {
    $and: [
      capaScopeFilter,
      {
        companyId: companyObjId,
        isArchived: false,
      },
    ],
  };

  const [docs, total, wonDeals] = await Promise.all([
    SupportIssue.find(query)
      .sort({ reportedAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit),
    SupportIssue.countDocuments(query),
    Deal.find({
      workspaceId: wsId,
      companyId: companyObjId,
      closureStatus: "Won",
      isArchived: false,
    })
      .select("_id dealName serviceProduct closedAt")
      .sort({ closedAt: -1 })
      .lean(),
  ]);

  const items = await enrichIssues(ctx.workspaceId, docs);
  return {
    items,
    total,
    deliveredServices: wonDeals.map((d) => ({
      id: d._id.toString(),
      dealName: d.dealName,
      serviceProduct: d.serviceProduct ?? "",
      closedAt: d.closedAt ? d.closedAt.toISOString() : null,
    })),
  };
}
