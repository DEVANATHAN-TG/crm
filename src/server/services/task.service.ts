import { Types } from "mongoose";
import { AuthContext } from "@/server/auth/withAuth";
import {
  AuthAccount,
  Company,
  Contact,
  Deal,
  Employee,
  ITaskDocument,
  Lead,
  Task,
  TaskPriority,
  TaskRelatedEntityType,
  TaskStatus,
  TaskType,
  Workspace,
} from "@/server/models";
import {
  assertAllowedEmployeeFilter,
  buildScopeFilter,
  getScopedRecordOrThrow,
  hasAction,
  requireAction,
} from "@/server/rbac";
import { createNotification } from "@/server/services/notification.service";
import { writeAuditLog } from "@/server/utils/audit";
import { parseDateRange } from "@/server/utils/dateRange";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/server/utils/errors";
import { updateWithVersion } from "@/server/utils/optimisticUpdate";
import { PaginationParams } from "@/server/utils/pagination";
import { getDayBoundsInTimeZone } from "@/server/utils/time";
import { CreateTaskInput, UpdateTaskInput } from "@/server/validators/task";

function assertValidObjectId(id: string, label = "ID"): void {
  if (!Types.ObjectId.isValid(id)) {
    throw new ValidationError(`Invalid ${label}`);
  }
}

async function assertActiveAssignee(
  workspaceId: string,
  employeeId: string
): Promise<void> {
  const [emp, auth] = await Promise.all([
    Employee.findOne({ _id: employeeId, workspaceId, isArchived: false }).lean(),
    AuthAccount.findOne({
      employeeId,
      workspaceId,
      accountStatus: "Active",
    }).lean(),
  ]);
  if (!emp || !auth) {
    throw new ValidationError("Assigned employee must be an active employee in this workspace");
  }
}

async function assertActiveRelatedEntity(
  workspaceId: string,
  entityType: TaskRelatedEntityType,
  entityId: string
): Promise<void> {
  let exists: unknown = null;
  if (entityType === "Lead") {
    exists = await Lead.findOne({ _id: entityId, workspaceId, isArchived: false }).lean();
  } else if (entityType === "Company") {
    exists = await Company.findOne({ _id: entityId, workspaceId, isArchived: false }).lean();
  } else if (entityType === "Contact") {
    exists = await Contact.findOne({ _id: entityId, workspaceId, isArchived: false }).lean();
  } else if (entityType === "Deal") {
    exists = await Deal.findOne({ _id: entityId, workspaceId, isArchived: false }).lean();
  }

  if (!exists) {
    throw new NotFoundError(`Active ${entityType} not found in this workspace`);
  }
}

export interface ResolvedRelatedEntity {
  type: TaskRelatedEntityType;
  id: string;
  label: string;
}

async function resolveRelatedEntities(
  workspaceId: string,
  tasks: ITaskDocument[]
): Promise<Map<string, ResolvedRelatedEntity>> {
  const leadIds: Types.ObjectId[] = [];
  const companyIds: Types.ObjectId[] = [];
  const contactIds: Types.ObjectId[] = [];
  const dealIds: Types.ObjectId[] = [];

  for (const t of tasks) {
    if (!t.relatedEntityType || !t.relatedEntityId) continue;
    if (t.relatedEntityType === "Lead") leadIds.push(t.relatedEntityId);
    else if (t.relatedEntityType === "Company") companyIds.push(t.relatedEntityId);
    else if (t.relatedEntityType === "Contact") contactIds.push(t.relatedEntityId);
    else if (t.relatedEntityType === "Deal") dealIds.push(t.relatedEntityId);
  }

  const [leads, companies, contacts, deals] = await Promise.all([
    leadIds.length > 0
      ? Lead.find({ _id: { $in: leadIds }, workspaceId }).select("fullName").lean()
      : Promise.resolve([]),
    companyIds.length > 0
      ? Company.find({ _id: { $in: companyIds }, workspaceId }).select("companyName").lean()
      : Promise.resolve([]),
    contactIds.length > 0
      ? Contact.find({ _id: { $in: contactIds }, workspaceId }).select("fullName").lean()
      : Promise.resolve([]),
    dealIds.length > 0
      ? Deal.find({ _id: { $in: dealIds }, workspaceId }).select("dealName").lean()
      : Promise.resolve([]),
  ]);

  const labelMap = new Map<string, ResolvedRelatedEntity>();
  for (const l of leads) {
    const id = l._id.toString();
    labelMap.set(`Lead:${id}`, { type: "Lead", id, label: l.fullName });
  }
  for (const c of companies) {
    const id = c._id.toString();
    labelMap.set(`Company:${id}`, { type: "Company", id, label: c.companyName });
  }
  for (const ct of contacts) {
    const id = ct._id.toString();
    labelMap.set(`Contact:${id}`, { type: "Contact", id, label: ct.fullName });
  }
  for (const d of deals) {
    const id = d._id.toString();
    labelMap.set(`Deal:${id}`, { type: "Deal", id, label: d.dealName });
  }

  return labelMap;
}

function attachRelatedEntity(
  task: ITaskDocument,
  labelMap: Map<string, ResolvedRelatedEntity>
) {
  const key =
    task.relatedEntityType && task.relatedEntityId
      ? `${task.relatedEntityType}:${task.relatedEntityId.toString()}`
      : null;
  return {
    ...task.toJSON(),
    relatedEntity: key ? labelMap.get(key) ?? null : null,
  };
}

async function findScopedTask(
  ctx: AuthContext,
  taskId: string
): Promise<ITaskDocument> {
  return getScopedRecordOrThrow(
    ctx,
    "Tasks",
    Task,
    taskId,
    { ownerField: "createdBy", assignedField: "assignedEmployeeId" },
    "Task"
  );
}

export type TaskSegment =
  | "today"
  | "upcoming"
  | "overdue"
  | "completed"
  | "my"
  | "assignedToMe";

export async function listTasks(
  ctx: AuthContext,
  pagination: PaginationParams,
  filters: {
    segment?: TaskSegment;
    status?: TaskStatus;
    priority?: TaskPriority;
    taskType?: TaskType;
    assignedEmployeeId?: string;
    relatedEntityType?: TaskRelatedEntityType;
    relatedEntityId?: string;
    isArchived?: boolean;
    dateFrom?: string;
    dateTo?: string;
  }
) {
  requireAction(ctx, "Tasks", "View");

  const [scopeFilter, workspace] = await Promise.all([
    buildScopeFilter(ctx, "Tasks", {
      ownerField: "createdBy",
      assignedField: "assignedEmployeeId",
    }),
    Workspace.findById(ctx.workspaceId).select("timeZone").lean(),
  ]);

  const query: Record<string, unknown> = {
    ...scopeFilter,
    isArchived: filters.isArchived ?? false,
  };

  const now = new Date();
  const timeZone = workspace?.timeZone ?? "UTC";
  const { endOfDay } = getDayBoundsInTimeZone(timeZone, now);

  if (filters.segment === "today") {
    query.dueAt = { $gte: now, $lte: endOfDay };
    query.status = { $in: ["Pending", "InProgress"] };
  } else if (filters.segment === "upcoming") {
    query.dueAt = { $gt: endOfDay };
    query.status = { $in: ["Pending", "InProgress"] };
  } else if (filters.segment === "overdue") {
    query.dueAt = { $lt: now };
    query.status = { $in: ["Pending", "InProgress"] };
  } else if (filters.segment === "completed") {
    query.status = { $in: ["Completed", "Cancelled"] };
  } else if (filters.segment === "my") {
    query.createdBy = ctx.employeeId;
  } else if (filters.segment === "assignedToMe") {
    query.assignedEmployeeId = ctx.employeeId;
  }

  if (filters.dateFrom || filters.dateTo) {
    const dueRange: Record<string, Date> = {};
    if (filters.dateFrom && filters.dateTo) {
      const range = parseDateRange(
        { dateFrom: filters.dateFrom, dateTo: filters.dateTo },
        timeZone
      );
      dueRange.$gte = range.from;
      dueRange.$lt = range.toExclusive;
    } else if (filters.dateFrom) {
      const range = parseDateRange(
        { dateFrom: filters.dateFrom, dateTo: filters.dateFrom },
        timeZone
      );
      dueRange.$gte = range.from;
    } else if (filters.dateTo) {
      const range = parseDateRange(
        { dateFrom: filters.dateTo, dateTo: filters.dateTo },
        timeZone
      );
      dueRange.$lt = range.toExclusive;
    }

    if (query.dueAt) {
      const existing = query.dueAt;
      delete query.dueAt;
      query.$and = [
        ...(Array.isArray(query.$and) ? query.$and : []),
        { dueAt: existing },
        { dueAt: dueRange },
      ];
    } else {
      query.dueAt = dueRange;
    }
  }

  if (filters.status) query.status = filters.status;
  if (filters.priority) query.priority = filters.priority;
  if (filters.taskType) query.taskType = filters.taskType;
  if (filters.assignedEmployeeId) {
    await assertAllowedEmployeeFilter(ctx, "Tasks", filters.assignedEmployeeId);
    query.assignedEmployeeId = filters.assignedEmployeeId;
  }
  if (filters.relatedEntityType) {
    query.relatedEntityType = filters.relatedEntityType;
  }
  if (filters.relatedEntityId) {
    assertValidObjectId(filters.relatedEntityId, "relatedEntityId");
    if (filters.relatedEntityType === "Lead") {
      requireAction(ctx, "Leads", "View");
      await getScopedRecordOrThrow(
        ctx,
        "Leads",
        Lead,
        filters.relatedEntityId,
        { ownerField: "createdBy", assignedField: "assignedEmployeeId" },
        "Lead"
      );
    } else if (filters.relatedEntityType === "Company") {
      requireAction(ctx, "Customers", "View");
      await getScopedRecordOrThrow(
        ctx,
        "Customers",
        Company,
        filters.relatedEntityId,
        { ownerField: "createdBy", assignedField: "assignedEmployeeId" },
        "Company"
      );
    } else if (filters.relatedEntityType === "Deal") {
      requireAction(ctx, "Deals", "View");
      await getScopedRecordOrThrow(
        ctx,
        "Deals",
        Deal,
        filters.relatedEntityId,
        { ownerField: "createdBy", assignedField: "assignedEmployeeId" },
        "Deal"
      );
    }
    query.relatedEntityId = filters.relatedEntityId;
  }

  const [tasks, total] = await Promise.all([
    Task.find(query)
      .sort({ dueAt: 1, createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit),
    Task.countDocuments(query),
  ]);

  const labelMap = await resolveRelatedEntities(ctx.workspaceId, tasks);
  const items = tasks.map((t) => attachRelatedEntity(t, labelMap));

  return { items, total };
}

export async function createTask(
  ctx: AuthContext,
  input: CreateTaskInput
): Promise<ITaskDocument> {
  requireAction(ctx, "Tasks", "Create");

  const assigneeId = input.assignedEmployeeId ?? ctx.employeeId;
  if (assigneeId !== ctx.employeeId) {
    requireAction(ctx, "Tasks", "Assign");
    await assertActiveAssignee(ctx.workspaceId, assigneeId);
  }

  if (input.relatedEntityType && input.relatedEntityId) {
    await assertActiveRelatedEntity(
      ctx.workspaceId,
      input.relatedEntityType,
      input.relatedEntityId
    );
  }

  const status: TaskStatus = input.status ?? "Pending";

  const [task] = await Task.create([
    {
      workspaceId: ctx.workspaceId,
      taskTitle: input.taskTitle,
      taskType: input.taskType ?? "Task",
      description: input.description,
      relatedEntityType: input.relatedEntityType ?? null,
      relatedEntityId: input.relatedEntityId ?? null,
      assignedEmployeeId: assigneeId,
      createdBy: ctx.employeeId,
      dueAt: new Date(input.dueAt),
      remindAt: input.remindAt ? new Date(input.remindAt) : null,
      priority: input.priority ?? "Normal",
      status,
      completedAt: status === "Completed" ? new Date() : null,
    },
  ]);

  await writeAuditLog({
    ctx,
    action: "TASK_CREATED",
    targetCollection: "tasks",
    targetId: task._id,
    newValue: { taskTitle: task.taskTitle, assignedEmployeeId: assigneeId },
  });

  if (assigneeId !== ctx.employeeId) {
    await createNotification({
      workspaceId: ctx.workspaceId,
      recipientEmployeeId: assigneeId,
      notificationType: "TaskReminder",
      severity: "Standard",
      title: "New Task Assigned",
      message: `Task "${task.taskTitle}" has been assigned to you.`,
      linkUrl: "/tasks",
    });
  }

  return task;
}

export async function getTaskById(ctx: AuthContext, taskId: string) {
  requireAction(ctx, "Tasks", "View");
  const task = await findScopedTask(ctx, taskId);
  const labelMap = await resolveRelatedEntities(ctx.workspaceId, [task]);
  return attachRelatedEntity(task, labelMap);
}

export async function updateTask(
  ctx: AuthContext,
  taskId: string,
  input: UpdateTaskInput
): Promise<ITaskDocument> {
  requireAction(ctx, "Tasks", "Edit");
  const existing = await findScopedTask(ctx, taskId);

  const effectiveDueAt = input.dueAt ? new Date(input.dueAt) : existing.dueAt;
  const effectiveRemindAt =
    input.remindAt !== undefined
      ? input.remindAt
        ? new Date(input.remindAt)
        : null
      : existing.remindAt;

  if (effectiveRemindAt && effectiveDueAt && effectiveRemindAt > effectiveDueAt) {
    throw new ValidationError("remindAt must be less than or equal to dueAt");
  }

  if (input.relatedEntityType && input.relatedEntityId) {
    await assertActiveRelatedEntity(
      ctx.workspaceId,
      input.relatedEntityType,
      input.relatedEntityId
    );
  }

  const nextAssignee =
    input.assignedEmployeeId !== undefined
      ? input.assignedEmployeeId ?? ctx.employeeId
      : existing.assignedEmployeeId.toString();

  if (nextAssignee !== existing.assignedEmployeeId.toString()) {
    requireAction(ctx, "Tasks", "Assign");
    await assertActiveAssignee(ctx.workspaceId, nextAssignee);
  }

  const updateFields: Record<string, unknown> = {};
  if (input.taskTitle !== undefined) updateFields.taskTitle = input.taskTitle;
  if (input.taskType !== undefined) updateFields.taskType = input.taskType;
  if (input.description !== undefined) updateFields.description = input.description ?? undefined;
  if (input.relatedEntityType !== undefined) {
    updateFields.relatedEntityType = input.relatedEntityType;
  }
  if (input.relatedEntityId !== undefined) {
    updateFields.relatedEntityId = input.relatedEntityId;
  }
  if (input.assignedEmployeeId !== undefined) {
    updateFields.assignedEmployeeId = nextAssignee;
  }
  if (input.dueAt !== undefined) {
    updateFields.dueAt = new Date(input.dueAt);
    updateFields.lastReminderSentAt = null;
  }
  if (input.remindAt !== undefined) {
    updateFields.remindAt = input.remindAt ? new Date(input.remindAt) : null;
    updateFields.lastReminderSentAt = null;
  }
  if (input.priority !== undefined) updateFields.priority = input.priority;
  if (input.status !== undefined) {
    updateFields.status = input.status;
    updateFields.completedAt = input.status === "Completed" ? new Date() : null;
  }

  const updated = await updateWithVersion<ITaskDocument>(
    Task,
    { _id: taskId, workspaceId: ctx.workspaceId },
    input.expectedVersion,
    updateFields
  );

  await writeAuditLog({
    ctx,
    action: "TASK_UPDATED",
    targetCollection: "tasks",
    targetId: updated._id,
  });

  return updated;
}

export async function completeTask(
  ctx: AuthContext,
  taskId: string
): Promise<ITaskDocument> {
  assertValidObjectId(taskId, "taskId");

  const task = await Task.findOne({ _id: taskId, workspaceId: ctx.workspaceId });
  if (!task) {
    throw new NotFoundError("Task not found");
  }

  const isAssignee = task.assignedEmployeeId.toString() === ctx.employeeId;
  if (!isAssignee && !hasAction(ctx.permissions, "Tasks", "Edit")) {
    throw new ForbiddenError("Only the assignee or users with Tasks.Edit can complete this task");
  }
  if (!isAssignee) {
    await findScopedTask(ctx, taskId);
  }

  if (task.isArchived) {
    throw new ConflictError("Archived tasks cannot be completed");
  }

  task.status = "Completed";
  task.completedAt = new Date();
  task.version += 1;
  await task.save();

  await writeAuditLog({
    ctx,
    action: "TASK_COMPLETED",
    targetCollection: "tasks",
    targetId: task._id,
  });

  return task;
}

export async function cancelTask(
  ctx: AuthContext,
  taskId: string
): Promise<ITaskDocument> {
  assertValidObjectId(taskId, "taskId");

  const task = await Task.findOne({ _id: taskId, workspaceId: ctx.workspaceId });
  if (!task) {
    throw new NotFoundError("Task not found");
  }

  const isAssignee = task.assignedEmployeeId.toString() === ctx.employeeId;
  if (!isAssignee && !hasAction(ctx.permissions, "Tasks", "Edit")) {
    throw new ForbiddenError("Only the assignee or users with Tasks.Edit can cancel this task");
  }
  if (!isAssignee) {
    await findScopedTask(ctx, taskId);
  }

  if (task.isArchived) {
    throw new ConflictError("Archived tasks cannot be cancelled");
  }

  task.status = "Cancelled";
  task.version += 1;
  await task.save();

  await writeAuditLog({
    ctx,
    action: "TASK_CANCELLED",
    targetCollection: "tasks",
    targetId: task._id,
  });

  return task;
}

export async function reopenTask(
  ctx: AuthContext,
  taskId: string
): Promise<ITaskDocument> {
  requireAction(ctx, "Tasks", "Edit");
  const task = await findScopedTask(ctx, taskId);

  if (task.isArchived) {
    throw new ConflictError("Archived tasks cannot be reopened");
  }

  task.status = "Pending";
  task.completedAt = null;
  task.version += 1;
  await task.save();

  await writeAuditLog({
    ctx,
    action: "TASK_REOPENED",
    targetCollection: "tasks",
    targetId: task._id,
  });

  return task;
}

export async function archiveTask(
  ctx: AuthContext,
  taskId: string
): Promise<ITaskDocument> {
  requireAction(ctx, "Tasks", "Delete");
  const task = await findScopedTask(ctx, taskId);

  if (task.isArchived) {
    return task;
  }

  task.isArchived = true;
  task.archivedAt = new Date();
  task.archivedBy = new Types.ObjectId(ctx.employeeId);
  task.version += 1;
  await task.save();

  await writeAuditLog({
    ctx,
    action: "TASK_ARCHIVED",
    targetCollection: "tasks",
    targetId: task._id,
  });

  return task;
}

export async function restoreTask(
  ctx: AuthContext,
  taskId: string
): Promise<ITaskDocument> {
  requireAction(ctx, "Tasks", "Delete");
  const task = await findScopedTask(ctx, taskId);

  if (!task.isArchived) {
    return task;
  }

  task.isArchived = false;
  task.archivedAt = null;
  task.archivedBy = null;
  task.version += 1;
  await task.save();

  await writeAuditLog({
    ctx,
    action: "TASK_RESTORED",
    targetCollection: "tasks",
    targetId: task._id,
  });

  return task;
}
