import crypto from "crypto";
import { serializeEmployee } from "@/server/auth/serializers";
import { hashToken } from "@/server/auth/tokens";
import { AuthContext } from "@/server/auth/withAuth";
import { AuthAccount, Employee, Workspace } from "@/server/models";
import { requireAction, requireAuthority } from "@/server/rbac";
import { writeAuditLog } from "@/server/utils/audit";
import { buildDiff } from "@/server/utils/diff";
import { NotFoundError, ValidationError } from "@/server/utils/errors";

export interface WorkspaceSettingsDto {
  id: string;
  companyName: string;
  slug: string;
  logo?: string;
  currencyCode: string;
  timeZone: string;
  leadSources: string[];
  leadIntakeEmployeeId?: string;
  hasWebhookKey: boolean;
}

export async function getWorkspaceSettings(
  ctx: AuthContext
): Promise<WorkspaceSettingsDto> {
  requireAction(ctx, "Settings", "View");

  const workspace = await Workspace.findById(ctx.workspaceId);
  if (!workspace) {
    throw new NotFoundError("Workspace not found");
  }

  return {
    id: workspace._id.toString(),
    companyName: workspace.companyName,
    slug: workspace.slug,
    logo: workspace.logo,
    currencyCode: workspace.currencyCode,
    timeZone: workspace.timeZone,
    leadSources: workspace.leadSources,
    leadIntakeEmployeeId: workspace.leadIntakeEmployeeId?.toString(),
    hasWebhookKey: Boolean(workspace.leadWebhookKeyHash),
  };
}

export async function updateWorkspaceSettings(
  ctx: AuthContext,
  input: {
    companyName: string;
    logo?: string | null;
    currencyCode: string;
    timeZone: string;
    leadSources: string[];
    leadIntakeEmployeeId: string;
    confirmCurrencyChange?: boolean;
  }
): Promise<WorkspaceSettingsDto> {
  requireAuthority(ctx, "Manage Workspace Settings");

  const workspace = await Workspace.findById(ctx.workspaceId);
  if (!workspace) {
    throw new NotFoundError("Workspace not found");
  }

  if (
    input.currencyCode !== workspace.currencyCode &&
    input.confirmCurrencyChange !== true
  ) {
    throw new ValidationError(
      "Changing currencyCode requires confirmCurrencyChange: true",
      undefined,
      "CONFIRMATION_REQUIRED"
    );
  }

  const [intakeEmployee, intakeAuth] = await Promise.all([
    Employee.findOne({
      _id: input.leadIntakeEmployeeId,
      workspaceId: ctx.workspaceId,
      isArchived: false,
    }).lean(),
    AuthAccount.findOne({
      employeeId: input.leadIntakeEmployeeId,
      workspaceId: ctx.workspaceId,
      accountStatus: "Active",
    }).lean(),
  ]);

  if (!intakeEmployee || !intakeAuth) {
    throw new ValidationError(
      "leadIntakeEmployeeId must refer to an active employee in this workspace"
    );
  }

  const beforeObj = workspace.toObject() as unknown as Record<string, unknown>;

  workspace.companyName = input.companyName;
  if (input.logo !== undefined) {
    workspace.logo = input.logo ?? undefined;
  }
  workspace.currencyCode = input.currencyCode;
  workspace.timeZone = input.timeZone;
  workspace.leadSources = input.leadSources;
  workspace.leadIntakeEmployeeId = intakeEmployee._id;
  await workspace.save();

  const afterObj = workspace.toObject() as unknown as Record<string, unknown>;
  const { previousValue, newValue } = buildDiff(beforeObj, afterObj, [
    "companyName",
    "logo",
    "currencyCode",
    "timeZone",
    "leadSources",
    "leadIntakeEmployeeId",
  ]);

  await writeAuditLog({
    ctx,
    action: "WORKSPACE_SETTINGS_UPDATED",
    targetCollection: "workspaces",
    targetId: workspace._id,
    previousValue,
    newValue,
  });

  return {
    id: workspace._id.toString(),
    companyName: workspace.companyName,
    slug: workspace.slug,
    logo: workspace.logo,
    currencyCode: workspace.currencyCode,
    timeZone: workspace.timeZone,
    leadSources: workspace.leadSources,
    leadIntakeEmployeeId: workspace.leadIntakeEmployeeId?.toString(),
    hasWebhookKey: Boolean(workspace.leadWebhookKeyHash),
  };
}

export async function rotateLeadWebhookKey(
  ctx: AuthContext
): Promise<{ webhookKey: string }> {
  requireAuthority(ctx, "Manage Workspace Settings");

  const workspace = await Workspace.findById(ctx.workspaceId);
  if (!workspace) {
    throw new NotFoundError("Workspace not found");
  }

  const rawKey = `whk_${crypto.randomBytes(24).toString("hex")}`;
  workspace.leadWebhookKeyHash = hashToken(rawKey);
  await workspace.save();

  await writeAuditLog({
    ctx,
    action: "LEAD_WEBHOOK_KEY_ROTATED",
    targetCollection: "workspaces",
    targetId: workspace._id,
    newValue: { rotatedAt: new Date().toISOString() },
  });

  return { webhookKey: rawKey };
}

export async function getOwnProfile(ctx: AuthContext) {
  const employee = await Employee.findOne({
    _id: ctx.employeeId,
    workspaceId: ctx.workspaceId,
    isArchived: false,
  });
  if (!employee) {
    throw new NotFoundError("Employee profile not found");
  }

  return serializeEmployee(employee);
}

export async function updateOwnProfile(
  ctx: AuthContext,
  input: {
    fullName?: string;
    phone?: string | null;
    notificationPreferences?: {
      leadAlerts?: boolean;
      taskReminders?: boolean;
      dealUpdates?: boolean;
      systemAnnouncements?: boolean;
    };
  }
) {
  const employee = await Employee.findOne({
    _id: ctx.employeeId,
    workspaceId: ctx.workspaceId,
    isArchived: false,
  });
  if (!employee) {
    throw new NotFoundError("Employee profile not found");
  }

  if (input.fullName !== undefined) {
    employee.fullName = input.fullName;
  }
  if (input.phone !== undefined) {
    employee.phone = input.phone ?? undefined;
  }
  if (input.notificationPreferences !== undefined) {
    employee.notificationPreferences = {
      leadAlerts:
        input.notificationPreferences.leadAlerts ??
        employee.notificationPreferences.leadAlerts,
      taskReminders:
        input.notificationPreferences.taskReminders ??
        employee.notificationPreferences.taskReminders,
      dealUpdates:
        input.notificationPreferences.dealUpdates ??
        employee.notificationPreferences.dealUpdates,
      systemAnnouncements:
        input.notificationPreferences.systemAnnouncements ??
        employee.notificationPreferences.systemAnnouncements,
    };
  }

  employee.version += 1;
  await employee.save();

  return serializeEmployee(employee);
}
