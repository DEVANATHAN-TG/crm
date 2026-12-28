import { Types } from "mongoose";
import { AuthContext } from "@/server/auth/withAuth";
import {
  Capa,
  CapaHistory,
  Company,
  CompanyHistory,
  CustomerInteraction,
  Deal,
  DealHistory,
  Employee,
  Lead,
  LeadHistory,
  Notification,
  SecurityAuditLog,
  SupportIssue,
  Task,
  Workspace,
} from "@/server/models";
import {
  buildScopeFilter,
  getScopedRecordOrThrow,
  requireAction,
  requireAuthority,
} from "@/server/rbac";
import { ModuleKey } from "@/server/types/rbac";
import { parseDateRange } from "@/server/utils/dateRange";
import { ValidationError } from "@/server/utils/errors";
import { PaginationParams } from "@/server/utils/pagination";
import type {
  AuditEntityType,
  ExplorerEvent,
  ExplorerResponse,
} from "@/types/audit";

export type { AuditEntityType, ExplorerEvent, ExplorerResponse };

const ENTITY_MODULE_MAP: Record<AuditEntityType, ModuleKey> = {
  Lead: "Leads",
  Employee: "Employees",
  Company: "Customers",
  Deal: "Deals",
  Issue: "Capa",
  Capa: "Capa",
};

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function assertValidObjectId(id: string, label = "ID"): void {
  if (!Types.ObjectId.isValid(id)) {
    throw new ValidationError(`Invalid ${label}`);
  }
}

export async function listAuditLogs(
  ctx: AuthContext,
  pagination: PaginationParams,
  filters: {
    actionCategory?: string;
    actorId?: string;
    dateFrom?: string;
    dateTo?: string;
  }
) {
  requireAuthority(ctx, "View Security Audit Logs");
  requireAction(ctx, "Settings", "View");

  const query: Record<string, unknown> = {
    workspaceId: ctx.workspaceId,
  };

  if (filters.actionCategory) {
    query.action = new RegExp(`^${escapeRegex(filters.actionCategory)}`, "i");
  }
  if (filters.actorId) {
    assertValidObjectId(filters.actorId, "actorId");
    query.actorId = filters.actorId;
  }

  if (filters.dateFrom || filters.dateTo) {
    const workspace = await Workspace.findById(ctx.workspaceId).select("timeZone").lean();
    const timeZone = workspace?.timeZone || "UTC";
    const { from, toExclusive } = parseDateRange(
      {
        dateFrom: filters.dateFrom ?? filters.dateTo,
        dateTo: filters.dateTo ?? filters.dateFrom,
      },
      timeZone
    );
    const createdAtFilter: Record<string, Date> = {};
    if (filters.dateFrom) createdAtFilter.$gte = from;
    if (filters.dateTo) createdAtFilter.$lt = toExclusive;
    query.createdAt = createdAtFilter;
  }

  const [logs, total] = await Promise.all([
    SecurityAuditLog.find(query)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    SecurityAuditLog.countDocuments(query),
  ]);

  const actorIds = Array.from(new Set(logs.map((l) => l.actorId.toString())));
  const actors =
    actorIds.length > 0
      ? await Employee.find({
          _id: { $in: actorIds },
          workspaceId: ctx.workspaceId,
        })
          .select("fullName email")
          .lean()
      : [];

  const actorMap = new Map(
    actors.map((a) => [a._id.toString(), { id: a._id.toString(), fullName: a.fullName, email: a.email }])
  );

  const items = logs.map((l) => ({
    ...l,
    id: l._id.toString(),
    actor: actorMap.get(l.actorId.toString()) ?? { id: l.actorId.toString() },
  }));

  return { items, total };
}

async function assertScopedEntityAccess(
  ctx: AuthContext,
  entityType: AuditEntityType,
  entityId: string
): Promise<string> {
  requireAuthority(ctx, "View Security Audit Logs");

  const moduleKey = ENTITY_MODULE_MAP[entityType];
  requireAction(ctx, moduleKey, "View");

  const scopeFields =
    entityType === "Employee"
      ? { ownerField: "_id", assignedField: "_id" }
      : entityType === "Capa"
        ? { ownerField: "createdBy", assignedField: "ownerEmployeeId" }
        : { ownerField: "createdBy", assignedField: "assignedEmployeeId" };

  if (entityType === "Lead") {
    const doc = await getScopedRecordOrThrow(ctx, "Leads", Lead, entityId, scopeFields, "Lead");
    return doc.fullName;
  }
  if (entityType === "Employee") {
    const doc = await getScopedRecordOrThrow(
      ctx,
      "Employees",
      Employee,
      entityId,
      scopeFields,
      "Employee"
    );
    return doc.fullName;
  }
  if (entityType === "Company") {
    const doc = await getScopedRecordOrThrow(
      ctx,
      "Customers",
      Company,
      entityId,
      scopeFields,
      "Company"
    );
    return doc.companyName;
  }
  if (entityType === "Issue") {
    const doc = await getScopedRecordOrThrow(
      ctx,
      "Capa",
      SupportIssue,
      entityId,
      scopeFields,
      "Support issue"
    );
    return `${doc.issueNumber} — ${doc.title}`;
  }
  if (entityType === "Capa") {
    const doc = await getScopedRecordOrThrow(
      ctx,
      "Capa",
      Capa,
      entityId,
      scopeFields,
      "CAPA"
    );
    return `${doc.capaNumber} — ${doc.title}`;
  }
  const doc = await getScopedRecordOrThrow(ctx, "Deals", Deal, entityId, scopeFields, "Deal");
  return doc.dealName;
}

export async function getAuditExplorer(
  ctx: AuthContext,
  entityType: AuditEntityType,
  entityId: string
): Promise<ExplorerResponse> {
  const entityLabel = await assertScopedEntityAccess(ctx, entityType, entityId);

  const windowStart = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000);
  const entityObjId = new Types.ObjectId(entityId);

  const [auditLogs, histories, tasks, interactions, notifications] = await Promise.all([
    SecurityAuditLog.find({
      workspaceId: ctx.workspaceId,
      $or: [
        { targetId: entityObjId },
        ...(entityType === "Employee" ? [{ actorId: entityObjId }] : []),
      ],
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean(),

    entityType === "Lead"
      ? LeadHistory.find({ workspaceId: ctx.workspaceId, leadId: entityObjId })
          .sort({ createdAt: -1 })
          .limit(100)
          .lean()
      : entityType === "Company"
        ? CompanyHistory.find({ workspaceId: ctx.workspaceId, companyId: entityObjId })
            .sort({ createdAt: -1 })
            .limit(100)
            .lean()
        : entityType === "Deal"
          ? DealHistory.find({ workspaceId: ctx.workspaceId, dealId: entityObjId })
              .sort({ createdAt: -1 })
              .limit(100)
              .lean()
          : entityType === "Issue"
            ? CapaHistory.find({ workspaceId: ctx.workspaceId, issueId: entityObjId })
                .sort({ createdAt: -1 })
                .limit(100)
                .lean()
            : entityType === "Capa"
              ? CapaHistory.find({ workspaceId: ctx.workspaceId, capaId: entityObjId })
                  .sort({ createdAt: -1 })
                  .limit(100)
                  .lean()
              : Promise.resolve([]),

    entityType === "Employee"
      ? Task.find({
          workspaceId: ctx.workspaceId,
          $or: [{ assignedEmployeeId: entityObjId }, { createdBy: entityObjId }],
        })
          .sort({ updatedAt: -1 })
          .limit(50)
          .lean()
      : entityType === "Issue" || entityType === "Capa"
        ? Promise.resolve([])
        : Task.find({
            workspaceId: ctx.workspaceId,
            relatedEntityType: entityType,
            relatedEntityId: entityObjId,
          })
            .sort({ updatedAt: -1 })
            .limit(50)
            .lean(),

    entityType === "Lead" || entityType === "Company"
      ? CustomerInteraction.find({
          workspaceId: ctx.workspaceId,
          entityType,
          entityId: entityObjId,
        })
          .sort({ occurredAt: -1 })
          .limit(50)
          .lean()
      : Promise.resolve([]),

    Notification.find({
      workspaceId: ctx.workspaceId,
      createdAt: { $gte: windowStart },
      ...(entityType === "Employee"
        ? { recipientEmployeeId: entityObjId }
        : { linkUrl: new RegExp(escapeRegex(entityId), "i") }),
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
  ]);

  const actorIdSet = new Set<string>();
  for (const log of auditLogs) actorIdSet.add(log.actorId.toString());
  for (const h of histories) {
    if ("performedBy" in h && h.performedBy) actorIdSet.add(h.performedBy.toString());
    if ("changedBy" in h && h.changedBy) actorIdSet.add(h.changedBy.toString());
  }
  for (const t of tasks) actorIdSet.add(t.createdBy.toString());
  for (const i of interactions) actorIdSet.add(i.performedBy.toString());
  for (const n of notifications) actorIdSet.add(n.recipientEmployeeId.toString());

  const actorDocs =
    actorIdSet.size > 0
      ? await Employee.find({
          _id: { $in: Array.from(actorIdSet) },
          workspaceId: ctx.workspaceId,
        })
          .select("fullName email")
          .lean()
      : [];

  const actorMap = new Map(
    actorDocs.map((a) => [
      a._id.toString(),
      { id: a._id.toString(), fullName: a.fullName, email: a.email },
    ])
  );

  const resolveActor = (id?: Types.ObjectId | null) => {
    if (!id) return null;
    const key = id.toString();
    return actorMap.get(key) ?? { id: key };
  };

  const events: ExplorerEvent[] = [];

  for (const log of auditLogs) {
    events.push({
      source: "security_audit_log",
      action: log.action,
      actor: resolveActor(log.actorId),
      relatedIds: {
        targetCollection: log.targetCollection,
        targetId: log.targetId?.toString() ?? null,
      },
      previousValue: log.previousValue ?? null,
      newValue: log.newValue ?? null,
      summary: `${log.action} on ${log.targetCollection}`,
      at: log.createdAt.toISOString(),
    });
  }

  for (const h of histories) {
    const isDealHistory = "eventType" in h && "changedBy" in h;
    const isCapaHistory = "eventType" in h && "performedBy" in h;
    const action = isDealHistory || isCapaHistory ? h.eventType : h.actionType;
    const actorId = isDealHistory ? h.changedBy : h.performedBy;
    events.push({
      source: `${entityType.toLowerCase()}_history`,
      action,
      actor: resolveActor(actorId),
      relatedIds: { entityId },
      previousValue: h.previousValue ?? null,
      newValue: h.newValue ?? null,
      summary: `${entityType} ${action}`,
      at: h.createdAt.toISOString(),
    });
  }

  for (const t of tasks) {
    events.push({
      source: "task",
      action: `TASK_${t.status.toUpperCase()}`,
      actor: resolveActor(t.createdBy),
      relatedIds: {
        taskId: t._id.toString(),
        assignedEmployeeId: t.assignedEmployeeId.toString(),
      },
      previousValue: null,
      newValue: { status: t.status, priority: t.priority, dueAt: t.dueAt },
      summary: `Task "${t.taskTitle}" (${t.status})`,
      at: t.updatedAt.toISOString(),
    });
  }

  for (const i of interactions) {
    events.push({
      source: "customer_interaction",
      action: `${i.channel.toUpperCase()}_${i.direction.toUpperCase()}`,
      actor: resolveActor(i.performedBy),
      relatedIds: {
        interactionId: i._id.toString(),
        contactId: i.contactId?.toString() ?? null,
        dealId: i.dealId?.toString() ?? null,
      },
      previousValue: null,
      newValue: { channel: i.channel, direction: i.direction },
      summary: i.summary,
      at: i.occurredAt.toISOString(),
    });
  }

  for (const n of notifications) {
    events.push({
      source: "notification",
      action: n.notificationType,
      actor: resolveActor(n.recipientEmployeeId),
      relatedIds: {
        notificationId: n._id.toString(),
        recipientEmployeeId: n.recipientEmployeeId.toString(),
      },
      previousValue: null,
      newValue: { severity: n.severity, isRead: n.isRead },
      summary: `${n.title}: ${n.message}`,
      at: n.createdAt.toISOString(),
    });
  }

  events.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  return {
    entity: {
      type: entityType,
      id: entityId,
      label: entityLabel,
    },
    events,
  };
}

export async function searchAuditEntities(
  ctx: AuthContext,
  entityType: AuditEntityType,
  queryText: string
) {
  requireAuthority(ctx, "View Security Audit Logs");
  const moduleKey = ENTITY_MODULE_MAP[entityType];
  requireAction(ctx, moduleKey, "View");

  const scopeFields =
    entityType === "Employee"
      ? { ownerField: "_id", assignedField: "_id" }
      : entityType === "Capa"
        ? { ownerField: "createdBy", assignedField: "ownerEmployeeId" }
        : { ownerField: "createdBy", assignedField: "assignedEmployeeId" };
  const scopeFilter = await buildScopeFilter(ctx, moduleKey, scopeFields);
  const regex = queryText ? new RegExp(escapeRegex(queryText), "i") : null;

  if (entityType === "Lead") {
    const filter: Record<string, unknown> = { ...scopeFilter };
    if (regex) {
      filter.$or = [{ fullName: regex }, { emailAddress: regex }, { companyName: regex }];
    }
    const docs = await Lead.find(filter)
      .select("fullName emailAddress leadStatus")
      .sort({ updatedAt: -1 })
      .limit(10)
      .lean();
    return docs.map((d) => ({
      id: d._id.toString(),
      label: d.fullName,
      subtitle: `${d.emailAddress} (${d.leadStatus})`,
    }));
  }

  if (entityType === "Employee") {
    const filter: Record<string, unknown> = { ...scopeFilter };
    if (regex) {
      filter.$or = [{ fullName: regex }, { email: regex }, { department: regex }];
    }
    const docs = await Employee.find(filter)
      .select("fullName email designation")
      .sort({ fullName: 1 })
      .limit(10)
      .lean();
    return docs.map((d) => ({
      id: d._id.toString(),
      label: d.fullName,
      subtitle: d.designation ? `${d.email} — ${d.designation}` : d.email,
    }));
  }

  if (entityType === "Company") {
    const filter: Record<string, unknown> = { ...scopeFilter };
    if (regex) {
      filter.$or = [{ companyName: regex }, { industry: regex }];
    }
    const docs = await Company.find(filter)
      .select("companyName industry")
      .sort({ companyName: 1 })
      .limit(10)
      .lean();
    return docs.map((d) => ({
      id: d._id.toString(),
      label: d.companyName,
      subtitle: d.industry ?? "Company",
    }));
  }

  if (entityType === "Issue") {
    const filter: Record<string, unknown> = { ...scopeFilter };
    if (regex) {
      filter.$or = [{ issueNumber: regex }, { title: regex }];
    }
    const docs = await SupportIssue.find(filter)
      .select("issueNumber title status")
      .sort({ updatedAt: -1 })
      .limit(10)
      .lean();
    return docs.map((d) => ({
      id: d._id.toString(),
      label: `${d.issueNumber} — ${d.title}`,
      subtitle: d.status,
    }));
  }

  if (entityType === "Capa") {
    const filter: Record<string, unknown> = { ...scopeFilter };
    if (regex) {
      filter.$or = [{ capaNumber: regex }, { title: regex }];
    }
    const docs = await Capa.find(filter)
      .select("capaNumber title status")
      .sort({ updatedAt: -1 })
      .limit(10)
      .lean();
    return docs.map((d) => ({
      id: d._id.toString(),
      label: `${d.capaNumber} — ${d.title}`,
      subtitle: d.status,
    }));
  }

  const filter: Record<string, unknown> = { ...scopeFilter };
  if (regex) {
    filter.$or = [{ dealName: regex }, { serviceProduct: regex }];
  }
  const docs = await Deal.find(filter)
    .select("dealName closureStatus")
    .sort({ updatedAt: -1 })
    .limit(10)
    .lean();
  return docs.map((d) => ({
    id: d._id.toString(),
    label: d.dealName,
    subtitle: d.closureStatus,
  }));
}
