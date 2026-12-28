import { z } from "zod";
import {
  ALL_MODULES,
  ALLOWED_MODULE_ACTIONS,
  SPECIAL_AUTHORITIES,
  VISIBILITY_SCOPE_ORDER,
} from "@/server/types/rbac";

const objectIdString = z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid ID format");

export const createEmployeeSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().toLowerCase().email("Invalid email address"),
  phone: z.string().trim().max(40).optional(),
  department: z.string().trim().max(80).optional(),
  designation: z.string().trim().max(80).optional(),
  supervisorEmployeeId: objectIdString.optional().nullable(),
});

export const updateEmployeeSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().toLowerCase().email("Invalid email address").optional(),
  phone: z.string().trim().max(40).optional().nullable(),
  department: z.string().trim().max(80).optional().nullable(),
  designation: z.string().trim().max(80).optional().nullable(),
  notificationPreferences: z
    .object({
      leadAlerts: z.boolean().optional(),
      taskReminders: z.boolean().optional(),
      dealUpdates: z.boolean().optional(),
      systemAnnouncements: z.boolean().optional(),
      capaAlerts: z.boolean().optional(),
    })
    .optional(),
  expectedVersion: z.number().int().min(0),
});

export const loginAccountPostSchema = z.object({
  action: z.enum(["Create", "Resend", "Reset"]),
});

export const loginAccountPatchSchema = z.object({
  action: z.enum(["Activate", "Deactivate", "ResetFailedAttempts"]),
});

export const setSupervisorSchema = z.object({
  supervisorEmployeeId: objectIdString.nullable(),
});

const actionEnum = z.enum(
  ALLOWED_MODULE_ACTIONS as unknown as [
    "View",
    "Create",
    "Edit",
    "Delete",
    "Assign",
    "Export",
    "Configure",
  ]
);

const scopeEnum = z.enum(
  VISIBILITY_SCOPE_ORDER as unknown as [
    "OwnRecords",
    "AssignedRecords",
    "DirectReports",
    "SubordinateHierarchy",
    "AllWorkspaceRecords",
  ]
);

const specialAuthorityEnum = z.enum(
  SPECIAL_AUTHORITIES as unknown as [
    "Manage Employee Permissions",
    "Create Employee Accounts",
    "Manage Login Accounts",
    "Manage Reporting Hierarchy",
    "Manage Pipeline Configuration",
    "Manage Workspace Settings",
    "View Security Audit Logs",
  ]
);

const moduleRuleSchema = z.object({
  actions: z.array(actionEnum),
  scope: scopeEnum,
});

const modulePermissionsShape = ALL_MODULES.reduce<
  Record<string, typeof moduleRuleSchema>
>((acc, mod) => {
  acc[mod] = moduleRuleSchema;
  return acc;
}, {});

export const updatePermissionsSchema = z.object({
  modulePermissions: z.object(modulePermissionsShape),
  specialAuthorities: z.array(specialAuthorityEnum),
  expectedVersion: z.number().int().min(0).optional(),
});

export const permissionPresetSchema = z.object({
  preset: z.enum(["INSIDE_SALES", "SALES_MANAGER", "REVOKE_ALL"]),
});
