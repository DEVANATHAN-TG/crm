import { Types } from "mongoose";
import { serializeEmployee, serializePermissions, SerializedPermissions } from "@/server/auth/serializers";
import { generateOneTimeToken } from "@/server/auth/tokens";
import { AuthContext } from "@/server/auth/withAuth";
import {
  AccountStatus,
  AuthAccount,
  Employee,
  IEmployeeDocument,
  ReportingHierarchy,
  UserPermission,
  Workspace,
} from "@/server/models";
import {
  buildScopeFilter,
  getDirectReportIds,
  getScope,
  getScopedRecordOrThrow,
  getSubordinateIds,
  hasAction,
  hasAuthority,
  requireAction,
  requireAuthority,
  wouldCreateHierarchyCycle,
} from "@/server/rbac";
import { createActivationLink } from "@/server/services/authAccount.service";
import {
  ALL_MODULES,
  ModuleKey,
  ModulePermissionRule,
  SpecialAuthority,
  VISIBILITY_SCOPE_ORDER,
} from "@/server/types/rbac";
import { writeAuditLog } from "@/server/utils/audit";
import { buildDiff } from "@/server/utils/diff";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/server/utils/errors";
import { updateWithVersion } from "@/server/utils/optimisticUpdate";
import { PaginationParams } from "@/server/utils/pagination";
import { withTransaction } from "@/server/utils/transaction";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function assertValidObjectId(id: string, label = "ID"): void {
  if (!Types.ObjectId.isValid(id)) {
    throw new ValidationError(`Invalid ${label}`);
  }
}

function computeInviteExpired(
  accountStatus: AccountStatus | null,
  activationExpiresAt?: Date | null
): boolean {
  if (accountStatus !== "Pending" || !activationExpiresAt) {
    return false;
  }
  return Date.now() > activationExpiresAt.getTime();
}

export interface EnrichedEmployee {
  id: string;
  workspaceId: string;
  fullName: string;
  email: string;
  phone?: string;
  department?: string;
  designation?: string;
  isWorkspaceOwner: boolean;
  isArchived: boolean;
  notificationPreferences: {
    leadAlerts: boolean;
    taskReminders: boolean;
    dealUpdates: boolean;
    systemAnnouncements: boolean;
    capaAlerts: boolean;
  };
  version: number;
  createdAt: string;
  updatedAt: string;
  accountStatus: AccountStatus | null;
  lastLoginAt: string | null;
  supervisorEmployeeId: string | null;
  inviteExpired: boolean;
}

function buildZeroInheritanceModules(): Record<ModuleKey, ModulePermissionRule> {
  return ALL_MODULES.reduce<Record<ModuleKey, ModulePermissionRule>>(
    (acc, mod) => {
      acc[mod] = { actions: [], scope: "OwnRecords" };
      return acc;
    },
    {} as Record<ModuleKey, ModulePermissionRule>
  );
}

export type PermissionPresetName = "INSIDE_SALES" | "SALES_MANAGER" | "REVOKE_ALL";

export function buildPresetPermissions(preset: PermissionPresetName): {
  modulePermissions: Record<ModuleKey, ModulePermissionRule>;
  specialAuthorities: SpecialAuthority[];
} {
  if (preset === "REVOKE_ALL") {
    return {
      modulePermissions: buildZeroInheritanceModules(),
      specialAuthorities: [],
    };
  }

  if (preset === "INSIDE_SALES") {
    return {
      modulePermissions: {
        Dashboard: { actions: ["View"], scope: "OwnRecords" },
        Leads: { actions: ["View", "Create", "Edit"], scope: "AssignedRecords" },
        Customers: { actions: ["View", "Create", "Edit"], scope: "AssignedRecords" },
        Deals: { actions: ["View", "Create", "Edit"], scope: "AssignedRecords" },
        Pipelines: { actions: ["View"], scope: "AllWorkspaceRecords" },
        Tasks: { actions: ["View", "Create", "Edit"], scope: "AssignedRecords" },
        Employees: { actions: ["View"], scope: "OwnRecords" },
        Reports: { actions: ["View"], scope: "OwnRecords" },
        Notifications: { actions: ["View"], scope: "OwnRecords" },
        Settings: { actions: [], scope: "OwnRecords" },
        Capa: { actions: [], scope: "OwnRecords" },
      },
      specialAuthorities: [],
    };
  }

  return {
    modulePermissions: {
      Dashboard: { actions: ["View"], scope: "SubordinateHierarchy" },
      Leads: {
        actions: ["View", "Create", "Edit", "Delete", "Assign", "Export"],
        scope: "SubordinateHierarchy",
      },
      Customers: {
        actions: ["View", "Create", "Edit", "Delete", "Assign", "Export"],
        scope: "SubordinateHierarchy",
      },
      Deals: {
        actions: ["View", "Create", "Edit", "Delete", "Assign", "Export"],
        scope: "SubordinateHierarchy",
      },
      Pipelines: { actions: ["View"], scope: "AllWorkspaceRecords" },
      Tasks: {
        actions: ["View", "Create", "Edit", "Delete", "Assign"],
        scope: "SubordinateHierarchy",
      },
      Employees: { actions: ["View"], scope: "SubordinateHierarchy" },
      Reports: { actions: ["View", "Export"], scope: "SubordinateHierarchy" },
      Notifications: { actions: ["View"], scope: "OwnRecords" },
      Settings: { actions: ["View"], scope: "OwnRecords" },
      Capa: { actions: ["View", "Create", "Edit"], scope: "AssignedRecords" },
    },
    specialAuthorities: ["Manage Reporting Hierarchy"],
  };
}

function assertBoundedDelegation(
  callerPermissions: SerializedPermissions,
  targetModulePermissions: Record<ModuleKey, ModulePermissionRule>,
  targetSpecialAuthorities: SpecialAuthority[]
): void {
  for (const mod of ALL_MODULES) {
    const callerRule = callerPermissions.modulePermissions[mod] ?? {
      actions: [],
      scope: "OwnRecords",
    };
    const requestedRule = targetModulePermissions[mod];

    for (const action of requestedRule.actions) {
      if (!callerRule.actions.includes(action)) {
        throw new ForbiddenError(
          `Bounded delegation violation: you do not hold '${action}' on ${mod}`
        );
      }
    }

    const callerScopeIdx = VISIBILITY_SCOPE_ORDER.indexOf(callerRule.scope);
    const requestedScopeIdx = VISIBILITY_SCOPE_ORDER.indexOf(requestedRule.scope);
    if (requestedScopeIdx > callerScopeIdx) {
      throw new ForbiddenError(
        `Bounded delegation violation: scope '${requestedRule.scope}' on ${mod} exceeds your scope '${callerRule.scope}'`
      );
    }
  }

  for (const authority of targetSpecialAuthorities) {
    if (!callerPermissions.specialAuthorities.includes(authority)) {
      throw new ForbiddenError(
        `Bounded delegation violation: you do not hold authority '${authority}'`
      );
    }
  }
}

export interface EmployeeOptionDto {
  id: string;
  fullName: string;
  designation?: string;
}

export async function listEmployeeOptions(
  ctx: AuthContext,
  params: { search?: string; limit?: number; module?: ModuleKey } = {}
): Promise<EmployeeOptionDto[]> {
  const canFetchOptions =
    hasAction(ctx.permissions, "Employees", "View") ||
    hasAction(ctx.permissions, "Leads", "Assign") ||
    hasAction(ctx.permissions, "Customers", "Assign") ||
    hasAction(ctx.permissions, "Deals", "Assign") ||
    hasAction(ctx.permissions, "Tasks", "Assign") ||
    (params.module ? hasAction(ctx.permissions, params.module, "View") : false);

  if (!canFetchOptions) {
    throw new ForbiddenError(
      "You do not have permission to view assignable employees"
    );
  }

  const limit = Math.min(Math.max(params.limit ?? 100, 1), 100);
  const activeAccounts = await AuthAccount.find({
    workspaceId: ctx.workspaceId,
    accountStatus: "Active",
  })
    .select("employeeId")
    .lean();

  let allowedIds: Types.ObjectId[] = activeAccounts.map((a) => a.employeeId);
  if (allowedIds.length === 0) return [];

  if (params.module) {
    const scope = getScope(ctx.permissions, params.module);
    if (scope !== "AllWorkspaceRecords") {
      const scopedSet = new Set<string>([ctx.employeeId]);
      if (scope === "DirectReports") {
        const directIds = await getDirectReportIds(ctx.workspaceId, ctx.employeeId);
        for (const id of directIds) scopedSet.add(id);
      } else if (scope === "SubordinateHierarchy") {
        const subIds = await getSubordinateIds(ctx.workspaceId, ctx.employeeId);
        for (const id of subIds) scopedSet.add(id);
      }
      allowedIds = allowedIds.filter((id) => scopedSet.has(id.toString()));
      if (allowedIds.length === 0) return [];
    }
  }

  const query: Record<string, unknown> = {
    _id: { $in: allowedIds },
    workspaceId: ctx.workspaceId,
    isArchived: false,
  };

  if (params.search?.trim()) {
    const regex = new RegExp(escapeRegex(params.search.trim()), "i");
    query.fullName = regex;
  }

  const docs = await Employee.find(query)
    .select("fullName designation")
    .sort({ fullName: 1 })
    .limit(limit)
    .lean();

  return docs.map((d) => ({
    id: d._id.toString(),
    fullName: d.fullName,
    ...(d.designation ? { designation: d.designation } : {}),
  }));
}

export async function listEmployees(
  ctx: AuthContext,
  pagination: PaginationParams,
  filters: {
    search?: string;
    department?: string;
    isArchived?: boolean;
    accountStatus?: AccountStatus;
  }
): Promise<{ items: EnrichedEmployee[]; total: number }> {
  requireAction(ctx, "Employees", "View");

  const scopeFilter = await buildScopeFilter(ctx, "Employees", {
    ownerField: "_id",
    assignedField: "_id",
  });

  const query: Record<string, unknown> = {
    ...scopeFilter,
    isArchived: filters.isArchived ?? false,
  };

  if (filters.department) {
    query.department = filters.department;
  }

  if (filters.search) {
    const regex = new RegExp(escapeRegex(filters.search), "i");
    query.$or = [{ fullName: regex }, { email: regex }];
  }

  if (filters.accountStatus) {
    const matchingAccounts = await AuthAccount.find({
      workspaceId: ctx.workspaceId,
      accountStatus: filters.accountStatus,
    })
      .select("employeeId")
      .lean();
    const matchingIds = matchingAccounts.map((a) => a.employeeId);
    query.$and = [
      ...(Array.isArray(query.$and) ? query.$and : []),
      { _id: { $in: matchingIds } },
    ];
  }

  const [employees, total] = await Promise.all([
    Employee.find(query)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit),
    Employee.countDocuments(query),
  ]);

  const employeeIds = employees.map((e) => e._id);
  const [accounts, hierarchies] = await Promise.all([
    AuthAccount.find({
      workspaceId: ctx.workspaceId,
      employeeId: { $in: employeeIds },
    }).lean(),
    ReportingHierarchy.find({
      workspaceId: ctx.workspaceId,
      employeeId: { $in: employeeIds },
    }).lean(),
  ]);

  const accountByEmployee = new Map(
    accounts.map((a) => [a.employeeId.toString(), a])
  );
  const supervisorByEmployee = new Map(
    hierarchies.map((h) => [
      h.employeeId.toString(),
      h.supervisorEmployeeId?.toString() ?? null,
    ])
  );

  const items: EnrichedEmployee[] = employees.map((emp) => {
    const base = serializeEmployee(emp);
    const acc = accountByEmployee.get(base.id);
    const accountStatus = acc?.accountStatus ?? null;

    return {
      ...base,
      accountStatus,
      lastLoginAt: acc?.lastLoginAt?.toISOString() ?? null,
      supervisorEmployeeId: supervisorByEmployee.get(base.id) ?? null,
      inviteExpired: computeInviteExpired(accountStatus, acc?.activationExpiresAt),
    };
  });

  return { items, total };
}

export interface HierarchyNode {
  employee: ReturnType<typeof serializeEmployee>;
  supervisorEmployeeId: string | null;
  children: HierarchyNode[];
}

export async function getEmployeeHierarchy(
  ctx: AuthContext
): Promise<{ nodes: HierarchyNode[] }> {
  requireAction(ctx, "Employees", "View");

  const scopeFilter = await buildScopeFilter(ctx, "Employees", {
    ownerField: "_id",
    assignedField: "_id",
  });

  const employees = await Employee.find({
    ...scopeFilter,
    isArchived: false,
  }).sort({ fullName: 1 });

  const employeeIds = employees.map((e) => e._id);
  const hierarchies = await ReportingHierarchy.find({
    workspaceId: ctx.workspaceId,
    employeeId: { $in: employeeIds },
  }).lean();

  const supervisorByEmployee = new Map<string, string | null>(
    hierarchies.map((h) => [
      h.employeeId.toString(),
      h.supervisorEmployeeId?.toString() ?? null,
    ])
  );

  const nodeMap = new Map<string, HierarchyNode>();
  for (const emp of employees) {
    const id = emp._id.toString();
    nodeMap.set(id, {
      employee: serializeEmployee(emp),
      supervisorEmployeeId: supervisorByEmployee.get(id) ?? null,
      children: [],
    });
  }

  const roots: HierarchyNode[] = [];
  for (const node of nodeMap.values()) {
    const supId = node.supervisorEmployeeId;
    if (supId && nodeMap.has(supId) && supId !== node.employee.id) {
      nodeMap.get(supId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return { nodes: roots };
}

export async function getEmployeeById(
  ctx: AuthContext,
  employeeId: string
): Promise<Record<string, unknown>> {
  requireAction(ctx, "Employees", "View");

  const scopedEmployee = await getScopedRecordOrThrow(
    ctx,
    "Employees",
    Employee,
    employeeId,
    { ownerField: "_id", assignedField: "_id" },
    "Employee"
  );

  const canViewPermissions =
    ctx.employeeId === employeeId ||
    hasAuthority(ctx.permissions, "Manage Employee Permissions");

  const [authAccount, hierarchy, userPermission] = await Promise.all([
    AuthAccount.findOne({
      employeeId,
      workspaceId: ctx.workspaceId,
    }).lean(),
    ReportingHierarchy.findOne({
      employeeId,
      workspaceId: ctx.workspaceId,
    }).lean(),
    canViewPermissions
      ? UserPermission.findOne({
          employeeId,
          workspaceId: ctx.workspaceId,
        })
      : Promise.resolve(null),
  ]);

  const accountStatus = authAccount?.accountStatus ?? null;

  return {
    employee: serializeEmployee(scopedEmployee),
    authAccount: authAccount
      ? {
          accountStatus,
          lastLoginAt: authAccount.lastLoginAt?.toISOString() ?? null,
          activationExpiresAt: authAccount.activationExpiresAt?.toISOString() ?? null,
          inviteExpired: computeInviteExpired(accountStatus, authAccount.activationExpiresAt),
          failedLoginAttempts: authAccount.failedLoginAttempts,
          lockedUntil: authAccount.lockedUntil?.toISOString() ?? null,
        }
      : null,
    supervisorEmployeeId: hierarchy?.supervisorEmployeeId?.toString() ?? null,
    ...(canViewPermissions && userPermission
      ? { permissions: serializePermissions(userPermission, scopedEmployee.isWorkspaceOwner) }
      : {}),
  };
}

export async function createEmployee(
  ctx: AuthContext,
  input: {
    fullName: string;
    email: string;
    phone?: string;
    department?: string;
    designation?: string;
    supervisorEmployeeId?: string | null;
  }
): Promise<ReturnType<typeof serializeEmployee>> {
  requireAction(ctx, "Employees", "Create");

  const [existingEmployee, existingAuth] = await Promise.all([
    Employee.findOne({ email: input.email }).lean(),
    AuthAccount.findOne({ email: input.email }).lean(),
  ]);
  if (existingEmployee || existingAuth) {
    throw new ConflictError(
      "This email is already registered",
      undefined,
      "EMAIL_ALREADY_REGISTERED"
    );
  }

  if (input.supervisorEmployeeId) {
    const supervisor = await Employee.findOne({
      _id: input.supervisorEmployeeId,
      workspaceId: ctx.workspaceId,
      isArchived: false,
    }).lean();
    if (!supervisor) {
      throw new NotFoundError("Supervisor employee not found or archived");
    }
  }

  const created = await withTransaction(async (session) => {
    const [employee] = await Employee.create(
      [
        {
          workspaceId: ctx.workspaceId,
          fullName: input.fullName,
          email: input.email,
          phone: input.phone,
          department: input.department,
          designation: input.designation,
          isWorkspaceOwner: false,
        },
      ],
      { session, ordered: true }
    );

    await UserPermission.create(
      [
        {
          workspaceId: ctx.workspaceId,
          employeeId: employee._id,
          modulePermissions: buildZeroInheritanceModules(),
          specialAuthorities: [],
        },
      ],
      { session, ordered: true }
    );

    if (input.supervisorEmployeeId) {
      await ReportingHierarchy.create(
        [
          {
            workspaceId: ctx.workspaceId,
            employeeId: employee._id,
            supervisorEmployeeId: input.supervisorEmployeeId,
          },
        ],
        { session, ordered: true }
      );
    }

    await writeAuditLog(
      {
        ctx,
        action: "EMPLOYEE_CREATED",
        targetCollection: "employees",
        targetId: employee._id,
        newValue: {
          fullName: employee.fullName,
          email: employee.email,
          department: employee.department,
          designation: employee.designation,
        },
      },
      session
    );

    return employee;
  });

  return serializeEmployee(created);
}

export async function updateEmployee(
  ctx: AuthContext,
  employeeId: string,
  input: {
    fullName?: string;
    email?: string;
    phone?: string | null;
    department?: string | null;
    designation?: string | null;
    notificationPreferences?: {
      leadAlerts?: boolean;
      taskReminders?: boolean;
      dealUpdates?: boolean;
      systemAnnouncements?: boolean;
      capaAlerts?: boolean;
    };
    expectedVersion: number;
  }
): Promise<ReturnType<typeof serializeEmployee>> {
  requireAction(ctx, "Employees", "Edit");
  assertValidObjectId(employeeId, "employeeId");

  const existing = await Employee.findOne({
    _id: employeeId,
    workspaceId: ctx.workspaceId,
  });
  if (!existing) {
    throw new NotFoundError("Employee not found");
  }

  const emailChanged = input.email !== undefined && input.email !== existing.email;
  if (emailChanged && input.email) {
    const [dupEmp, dupAuth] = await Promise.all([
      Employee.findOne({
        email: input.email,
        _id: { $ne: employeeId },
      }).lean(),
      AuthAccount.findOne({
        email: input.email,
        employeeId: { $ne: employeeId },
      }).lean(),
    ]);
    if (dupEmp || dupAuth) {
      throw new ConflictError(
        "This email is already registered",
        undefined,
        "EMAIL_ALREADY_REGISTERED"
      );
    }
  }

  const updateFields: Record<string, unknown> = {};
  if (input.fullName !== undefined) updateFields.fullName = input.fullName;
  if (input.email !== undefined) updateFields.email = input.email;
  if (input.phone !== undefined) updateFields.phone = input.phone ?? undefined;
  if (input.department !== undefined) updateFields.department = input.department ?? undefined;
  if (input.designation !== undefined) updateFields.designation = input.designation ?? undefined;
  if (input.notificationPreferences !== undefined) {
    updateFields.notificationPreferences = {
      leadAlerts:
        input.notificationPreferences.leadAlerts ?? existing.notificationPreferences.leadAlerts,
      taskReminders:
        input.notificationPreferences.taskReminders ??
        existing.notificationPreferences.taskReminders,
      dealUpdates:
        input.notificationPreferences.dealUpdates ?? existing.notificationPreferences.dealUpdates,
      systemAnnouncements:
        input.notificationPreferences.systemAnnouncements ??
        existing.notificationPreferences.systemAnnouncements,
      capaAlerts:
        input.notificationPreferences.capaAlerts ??
        existing.notificationPreferences.capaAlerts ??
        true,
    };
  }

  const updated = await withTransaction(async (session) => {
    const nextDoc = await updateWithVersion<IEmployeeDocument>(
      Employee,
      { _id: employeeId, workspaceId: ctx.workspaceId },
      input.expectedVersion,
      updateFields,
      session
    );

    if (emailChanged && input.email) {
      await AuthAccount.updateOne(
        { employeeId, workspaceId: ctx.workspaceId },
        { $set: { email: input.email }, $inc: { sessionVersion: 1 } },
        { session }
      );
    }

    const beforeObj = existing.toObject() as unknown as Record<string, unknown>;
    const afterObj = nextDoc.toObject() as unknown as Record<string, unknown>;
    const { previousValue, newValue } = buildDiff(beforeObj, afterObj, [
      "fullName",
      "email",
      "phone",
      "department",
      "designation",
      "notificationPreferences",
    ]);

    await writeAuditLog(
      {
        ctx,
        action: "EMPLOYEE_UPDATED",
        targetCollection: "employees",
        targetId: nextDoc._id,
        previousValue,
        newValue,
      },
      session
    );

    return nextDoc;
  });

  return serializeEmployee(updated);
}

export async function archiveEmployee(
  ctx: AuthContext,
  employeeId: string
): Promise<ReturnType<typeof serializeEmployee>> {
  requireAction(ctx, "Employees", "Delete");
  assertValidObjectId(employeeId, "employeeId");

  const employee = await Employee.findOne({
    _id: employeeId,
    workspaceId: ctx.workspaceId,
  });
  if (!employee) {
    throw new NotFoundError("Employee not found");
  }

  if (employee.isWorkspaceOwner) {
    throw new ForbiddenError("Workspace owner cannot be archived");
  }

  const workspace = await Workspace.findById(ctx.workspaceId).lean();
  if (workspace?.leadIntakeEmployeeId?.toString() === employeeId) {
    throw new ConflictError(
      "Cannot archive the workspace lead intake employee. Reassign lead intake first."
    );
  }

  if (employee.isArchived) {
    return serializeEmployee(employee);
  }

  const archived = await withTransaction(async (session) => {
    const updated = await Employee.findOneAndUpdate(
      { _id: employeeId, workspaceId: ctx.workspaceId },
      {
        $set: {
          isArchived: true,
          archivedAt: new Date(),
          archivedBy: ctx.employeeId,
        },
        $inc: { version: 1 },
      },
      { new: true, session }
    );

    if (!updated) {
      throw new NotFoundError("Employee not found");
    }

    await AuthAccount.updateOne(
      { employeeId, workspaceId: ctx.workspaceId },
      {
        $set: { accountStatus: "Deactivated" },
        $inc: { sessionVersion: 1 },
      },
      { session }
    );

    await writeAuditLog(
      {
        ctx,
        action: "EMPLOYEE_ARCHIVED",
        targetCollection: "employees",
        targetId: updated._id,
        previousValue: { isArchived: false },
        newValue: { isArchived: true },
      },
      session
    );

    return updated;
  });

  return serializeEmployee(archived);
}

export async function restoreEmployee(
  ctx: AuthContext,
  employeeId: string
): Promise<ReturnType<typeof serializeEmployee>> {
  requireAction(ctx, "Employees", "Delete");
  assertValidObjectId(employeeId, "employeeId");

  const employee = await Employee.findOne({
    _id: employeeId,
    workspaceId: ctx.workspaceId,
  });
  if (!employee) {
    throw new NotFoundError("Employee not found");
  }

  if (!employee.isArchived) {
    return serializeEmployee(employee);
  }

  const restored = await withTransaction(async (session) => {
    const updated = await Employee.findOneAndUpdate(
      { _id: employeeId, workspaceId: ctx.workspaceId },
      {
        $set: {
          isArchived: false,
          archivedAt: null,
          archivedBy: null,
        },
        $inc: { version: 1 },
      },
      { new: true, session }
    );

    if (!updated) {
      throw new NotFoundError("Employee not found");
    }

    await writeAuditLog(
      {
        ctx,
        action: "EMPLOYEE_RESTORED",
        targetCollection: "employees",
        targetId: updated._id,
        previousValue: { isArchived: true },
        newValue: { isArchived: false },
      },
      session
    );

    return updated;
  });

  return serializeEmployee(restored);
}

export async function provisionLoginAccount(
  ctx: AuthContext,
  employeeId: string,
  action: "Create" | "Resend" | "Reset"
): Promise<{ sent: boolean; expiresAt: string; activateUrl?: string }> {
  const canCreate = hasAuthority(ctx.permissions, "Create Employee Accounts");
  const canManage = hasAuthority(ctx.permissions, "Manage Login Accounts");
  if (!canCreate && !canManage) {
    throw new ForbiddenError(
      "Missing required authority: Create Employee Accounts or Manage Login Accounts"
    );
  }

  assertValidObjectId(employeeId, "employeeId");

  const shouldExposeLink =
    process.env.EXPOSE_DEV_LINKS === "true" ||
    process.env.NODE_ENV !== "production";

  let linkUrl: string;
  let expiresAt: Date;

  if (action === "Reset") {
    const authAccount = await AuthAccount.findOne({
      employeeId,
      workspaceId: ctx.workspaceId,
    });
    if (!authAccount) {
      throw new NotFoundError("Auth account not found");
    }
    const { rawToken, tokenHash, expiresAt: resetExpiresAt } =
      generateOneTimeToken();
    authAccount.resetTokenHash = tokenHash;
    authAccount.resetExpiresAt = resetExpiresAt;
    await authAccount.save();
    const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(
      /\/+$/,
      ""
    );
    linkUrl = `${appUrl}/reset-password?token=${rawToken}`;
    expiresAt = resetExpiresAt;
  } else {
    const result = await createActivationLink(employeeId, {
      workspaceId: ctx.workspaceId,
      allowReset: false,
    });
    linkUrl = result.activationLink;
    expiresAt = result.expiresAt;
  }

  await writeAuditLog({
    ctx,
    action: `LOGIN_ACCOUNT_${action.toUpperCase()}`,
    targetCollection: "auth_accounts",
    targetId: employeeId,
    newValue: { action, expiresAt },
  });

  // Security guard: do NOT enable EXPOSE_DEV_LINKS in real production.
  if (shouldExposeLink) {
    return {
      sent: true,
      expiresAt: expiresAt.toISOString(),
      activateUrl: linkUrl,
    };
  }

  // TODO: Integrate transactional email service to send linkUrl (never log the token)
  return {
    sent: true,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function manageLoginAccountStatus(
  ctx: AuthContext,
  employeeId: string,
  action: "Activate" | "Deactivate" | "ResetFailedAttempts"
): Promise<{ accountStatus: AccountStatus; failedLoginAttempts: number }> {
  requireAuthority(ctx, "Manage Login Accounts");
  assertValidObjectId(employeeId, "employeeId");

  const [employee, authAccount] = await Promise.all([
    Employee.findOne({ _id: employeeId, workspaceId: ctx.workspaceId }),
    AuthAccount.findOne({ employeeId, workspaceId: ctx.workspaceId }).select("+passwordHash"),
  ]);

  if (!employee) {
    throw new NotFoundError("Employee not found");
  }
  if (!authAccount) {
    throw new NotFoundError("Login account not found for this employee");
  }

  const previousStatus = authAccount.accountStatus;

  if (action === "Deactivate") {
    if (employee.isWorkspaceOwner) {
      throw new ForbiddenError("Workspace owner login account cannot be deactivated");
    }
    authAccount.accountStatus = "Deactivated";
    authAccount.sessionVersion += 1;
  } else if (action === "Activate") {
    if (!authAccount.passwordHash) {
      throw new ConflictError(
        "Cannot activate account before the user completes initial password setup"
      );
    }
    authAccount.accountStatus = "Active";
    authAccount.failedLoginAttempts = 0;
    authAccount.lockedUntil = null;
  } else {
    authAccount.failedLoginAttempts = 0;
    authAccount.lockedUntil = null;
  }

  await authAccount.save();

  await writeAuditLog({
    ctx,
    action: `LOGIN_ACCOUNT_${action.toUpperCase()}`,
    targetCollection: "auth_accounts",
    targetId: authAccount._id,
    previousValue: { accountStatus: previousStatus },
    newValue: {
      accountStatus: authAccount.accountStatus,
      failedLoginAttempts: authAccount.failedLoginAttempts,
    },
  });

  return {
    accountStatus: authAccount.accountStatus,
    failedLoginAttempts: authAccount.failedLoginAttempts,
  };
}

export async function setEmployeeSupervisor(
  ctx: AuthContext,
  employeeId: string,
  supervisorEmployeeId: string | null
): Promise<{ employeeId: string; supervisorEmployeeId: string | null }> {
  requireAuthority(ctx, "Manage Reporting Hierarchy");
  assertValidObjectId(employeeId, "employeeId");

  const employee = await Employee.findOne({
    _id: employeeId,
    workspaceId: ctx.workspaceId,
    isArchived: false,
  }).lean();
  if (!employee) {
    throw new NotFoundError("Employee not found or archived");
  }

  if (supervisorEmployeeId !== null) {
    const supervisor = await Employee.findOne({
      _id: supervisorEmployeeId,
      workspaceId: ctx.workspaceId,
      isArchived: false,
    }).lean();
    if (!supervisor) {
      throw new NotFoundError("Supervisor employee not found or archived");
    }

    const createsCycle = await wouldCreateHierarchyCycle(
      ctx.workspaceId,
      employeeId,
      supervisorEmployeeId
    );
    if (createsCycle) {
      throw new ValidationError(
        "Assigning this supervisor would create a reporting hierarchy cycle"
      );
    }
  }

  const existing = await ReportingHierarchy.findOne({
    workspaceId: ctx.workspaceId,
    employeeId,
  }).lean();

  await ReportingHierarchy.findOneAndUpdate(
    { workspaceId: ctx.workspaceId, employeeId },
    { $set: { supervisorEmployeeId } },
    { upsert: true, new: true }
  );

  await writeAuditLog({
    ctx,
    action: "REPORTING_HIERARCHY_UPDATED",
    targetCollection: "reporting_hierarchies",
    targetId: employeeId,
    previousValue: {
      supervisorEmployeeId: existing?.supervisorEmployeeId?.toString() ?? null,
    },
    newValue: { supervisorEmployeeId },
  });

  return {
    employeeId,
    supervisorEmployeeId,
  };
}

export async function getEmployeePermissions(
  ctx: AuthContext,
  employeeId: string
): Promise<SerializedPermissions> {
  assertValidObjectId(employeeId, "employeeId");

  const isSelf = ctx.employeeId === employeeId;
  if (!isSelf) {
    requireAuthority(ctx, "Manage Employee Permissions");
  }

  const employee = await getScopedRecordOrThrow(
    ctx,
    "Employees",
    Employee,
    employeeId,
    { ownerField: "_id", assignedField: "_id" },
    "Employee"
  );

  const userPermission = await UserPermission.findOne({
    employeeId: employee._id,
    workspaceId: ctx.workspaceId,
  });

  if (!userPermission) {
    throw new NotFoundError("Employee permissions not found");
  }

  return serializePermissions(userPermission, employee.isWorkspaceOwner);
}

export async function updateEmployeePermissions(
  ctx: AuthContext,
  employeeId: string,
  input: {
    modulePermissions: Record<ModuleKey, ModulePermissionRule>;
    specialAuthorities: SpecialAuthority[];
  }
): Promise<SerializedPermissions> {
  requireAuthority(ctx, "Manage Employee Permissions");
  assertValidObjectId(employeeId, "employeeId");

  if (ctx.employeeId === employeeId) {
    throw new ForbiddenError("You cannot modify your own permissions");
  }

  const [employee, existingPerm] = await Promise.all([
    Employee.findOne({ _id: employeeId, workspaceId: ctx.workspaceId }),
    UserPermission.findOne({ employeeId, workspaceId: ctx.workspaceId }),
  ]);

  if (!employee || !existingPerm) {
    throw new NotFoundError("Employee permissions not found");
  }

  if (employee.isWorkspaceOwner) {
    throw new ForbiddenError("Workspace owner permissions cannot be modified");
  }

  assertBoundedDelegation(
    ctx.permissions,
    input.modulePermissions,
    input.specialAuthorities
  );

  const previousValue = {
    modulePermissions: existingPerm.modulePermissions,
    specialAuthorities: existingPerm.specialAuthorities,
  };

  existingPerm.modulePermissions = input.modulePermissions;
  existingPerm.specialAuthorities = input.specialAuthorities;
  await existingPerm.save();

  await writeAuditLog({
    ctx,
    action: "EMPLOYEE_PERMISSIONS_UPDATED",
    targetCollection: "user_permissions",
    targetId: existingPerm._id,
    previousValue,
    newValue: {
      modulePermissions: existingPerm.modulePermissions,
      specialAuthorities: existingPerm.specialAuthorities,
    },
  });

  return serializePermissions(existingPerm, employee.isWorkspaceOwner);
}

export async function applyEmployeePermissionPreset(
  ctx: AuthContext,
  employeeId: string,
  preset: PermissionPresetName
): Promise<SerializedPermissions> {
  const presetData = buildPresetPermissions(preset);
  return updateEmployeePermissions(ctx, employeeId, presetData);
}
