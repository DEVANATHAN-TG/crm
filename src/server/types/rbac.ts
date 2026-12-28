export type ModuleKey =
  | "Dashboard"
  | "Leads"
  | "Customers"
  | "Deals"
  | "Pipelines"
  | "Tasks"
  | "Employees"
  | "Reports"
  | "Notifications"
  | "Settings"
  | "Capa";

export type ActionPermission =
  | "View"
  | "Create"
  | "Edit"
  | "Delete"
  | "Assign"
  | "Export"
  | "Configure"
  | "Filter"
  | "Log";

export type VisibilityScope =
  | "OwnRecords"
  | "AssignedRecords"
  | "DirectReports"
  | "SubordinateHierarchy"
  | "AllWorkspaceRecords";

export type SpecialAuthority =
  | "Manage Employee Permissions"
  | "Create Employee Accounts"
  | "Manage Login Accounts"
  | "Manage Reporting Hierarchy"
  | "Manage Pipeline Configuration"
  | "Manage Workspace Settings"
  | "View Security Audit Logs";

export const ALL_MODULES: readonly ModuleKey[] = [
  "Dashboard",
  "Leads",
  "Customers",
  "Deals",
  "Pipelines",
  "Tasks",
  "Employees",
  "Reports",
  "Notifications",
  "Settings",
  "Capa",
] as const;

export const ALLOWED_MODULE_ACTIONS: readonly ActionPermission[] = [
  "View",
  "Create",
  "Edit",
  "Delete",
  "Assign",
  "Export",
  "Configure",
] as const;

export const VISIBILITY_SCOPE_ORDER: VisibilityScope[] = [
  "OwnRecords",
  "AssignedRecords",
  "DirectReports",
  "SubordinateHierarchy",
  "AllWorkspaceRecords",
];

export const SPECIAL_AUTHORITIES: readonly SpecialAuthority[] = [
  "Manage Employee Permissions",
  "Create Employee Accounts",
  "Manage Login Accounts",
  "Manage Reporting Hierarchy",
  "Manage Pipeline Configuration",
  "Manage Workspace Settings",
  "View Security Audit Logs",
] as const;

export interface ModulePermissionRule {
  actions: ActionPermission[];
  scope: VisibilityScope;
}
