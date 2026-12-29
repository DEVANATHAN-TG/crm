// ==========================================
// 1. ACCESS CONTROL & PERMISSIONS (REV. 4)
// ==========================================

export type ModuleKey =
  | 'Dashboard'
  | 'Leads'
  | 'Customers'
  | 'Deals'
  | 'Pipelines'
  | 'Tasks'
  | 'Employees'
  | 'Reports'
  | 'Notifications'
  | 'Settings'
  | 'Capa';

export type ActionPermission =
  | 'View'
  | 'Create'
  | 'Edit'
  | 'Delete' // Soft Archive & Restore
  | 'Assign'
  | 'Export'
  | 'Configure' // Reserved per Rev. 4
  | 'Filter'
  | 'Log';

export type VisibilityScope =
  | 'OwnRecords'
  | 'AssignedRecords'
  | 'DirectReports'
  | 'SubordinateHierarchy'
  | 'AllWorkspaceRecords';

/**
 * Simplified 3-tier scope helper union for UI summaries ('own' | 'team' | 'all').
 */
export type SimpleVisibilityScope = 'own' | 'team' | 'all';

export type SpecialAuthority =
  | 'Manage Employee Permissions'
  | 'Create Employee Accounts'
  | 'Manage Login Accounts'
  | 'Manage Reporting Hierarchy'
  | 'Manage Pipeline Configuration'
  | 'Manage Workspace Settings'
  | 'View Security Audit Logs';

export interface ModulePermissionRule {
  actions: ActionPermission[];
  scope: VisibilityScope;
}

export interface UserPermissions {
  employeeId: string;
  isWorkspaceOwner: boolean;
  modulePermissions: Record<ModuleKey, ModulePermissionRule>;
  specialAuthorities: SpecialAuthority[];
}

export type UserPermission = UserPermissions;

// ==========================================
// 2. CORE WORKSPACE & IDENTITY ENTITIES
// ==========================================

export interface Workspace {
  id: string;
  slug: string;
  companyName: string;
  logoUrl?: string;
  currencyCode: string; // ISO 4217 (e.g., INR, USD)
  timeZone: string;     // IANA (e.g., Asia/Kolkata, UTC)
  ownerEmployeeId: string;
  leadSources: string[];
  serviceTypes?: string[];
  leadWebhookKeyMasked?: string;
}

export interface NotificationPreferences {
  leadAlerts: boolean;
  taskReminders: boolean;
  dealUpdates: boolean;
  systemAnnouncements: boolean;
  capaAlerts: boolean;
  // Critical alerts (SecurityAlert, PermissionChanged, AccountChanged) are always locked ON
}

export interface Employee {
  id: string;
  workspaceId: string;
  fullName: string;
  email: string;
  phone?: string;
  department?: string;
  designation?: string; // Metadata only; never grants permissions
  accountStatus: 'Pending' | 'Active' | 'Deactivated';
  supervisorEmployeeId?: string;
  isArchived: boolean;
  notificationPreferences: NotificationPreferences;
  createdAt: string;
}

/**
 * Strictly decoupled from Employee profile per 18-collection architecture.
 * Holds credential lifecycle, activation TTL, and login state.
 */
export interface AuthAccount {
  id: string;
  workspaceId: string;
  employeeId: string;
  email: string;
  status: 'Pending' | 'Active' | 'Deactivated';
  lastLoginAt?: string;
  activationExpiresAt?: string;
  passwordUpdatedAt?: string;
  failedLoginAttempts: number;
  createdAt: string;
}

/**
 * Explicit reporting hierarchy edge mapping an employee to their supervisor.
 */
export interface ReportingHierarchy {
  id: string;
  workspaceId: string;
  employeeId: string;
  supervisorEmployeeId?: string;
  effectiveFrom: string;
  updatedBy: string;
}

// ==========================================
// 3. SALES & CRM ENTITIES
// ==========================================

export type LeadStatus =
  | 'New'
  | 'Contacted'
  | 'Qualified'
  | 'Proposal Sent'
  | 'Negotiation'
  | 'Won'
  | 'Lost';

export interface Lead {
  id: string;
  workspaceId: string;
  fullName: string;
  emailAddress: string;
  phoneNumber?: string;
  companyName?: string;
  serviceInterested: string;
  leadSource: string;
  leadStatus: LeadStatus;
  assignedEmployeeId?: string;
  assignedBy?: { id: string; fullName: string } | null;
  assignedAt?: string | null;
  additionalNotes?: string;
  createdBy: string; // Immutable
  convertedAt?: string;
  convertedCompanyId?: string;
  convertedContactId?: string;
  convertedDealId?: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Company {
  id: string;
  workspaceId: string;
  companyName: string;
  industry?: string;
  website?: string;
  location?: string;
  assignedEmployeeId?: string;
  createdBy: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Contact {
  id: string;
  workspaceId: string;
  fullName: string;
  email: string;
  phone: string;
  companyId: string;
  companyName?: string;
  companyIsArchived?: boolean;
  designation?: string;
  isPrimary?: boolean;
  assignedEmployeeId?: string;
  sourceLeadId?: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type StageCategory = 'Open' | 'Won' | 'Lost';

export interface PipelineStage {
  id: string;
  workspaceId: string;
  pipelineId: string;
  stageName: string;
  stageOrder: number;
  stageCategory: StageCategory;
  probability?: number;
  isArchived: boolean;
}

export interface Pipeline {
  id: string;
  workspaceId: string;
  pipelineName: string;
  isDefault: boolean;
  isArchived: boolean;
  stages: PipelineStage[];
}

export interface Deal {
  id: string;
  workspaceId: string;
  dealName: string;
  companyId: string;
  companyName?: string;
  companyIsArchived?: boolean;
  contactId: string;
  contactName?: string;
  pipelineId: string;
  dealStageId: string;
  relatedLeadId?: string;
  serviceProduct: string;
  dealValue: number; // Decimal128 in MongoDB
  expectedClosingDate: string;
  assignedEmployeeId?: string;
  closureStatus: 'Open' | 'Won' | 'Lost';
  lostReason?: string; // Mandatory when closureStatus === 'Lost'
  closedAt?: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaskItem {
  id: string;
  workspaceId: string;
  taskTitle: string;
  taskType: 'Task' | 'FollowUp';
  description?: string;
  relatedEntityType?: 'Lead' | 'Company' | 'Contact' | 'Deal';
  relatedEntityId?: string;
  assignedEmployeeId: string;
  dueAt: string;
  remindAt?: string;
  lastReminderSentAt?: string; // Permanent traceability even after 180d TTL
  priority: 'Low' | 'Normal' | 'High' | 'Urgent';
  status: 'Pending' | 'In Progress' | 'Completed' | 'Cancelled';
  completedAt?: string;
  isArchived: boolean;
  createdAt: string;
}

// ==========================================
// 4. HISTORIES, INTERACTIONS & AUDIT LOGS
// ==========================================

export interface HistoryRecord {
  id: string;
  entityType: 'Lead' | 'Company' | 'Deal';
  entityId: string;
  actionType: string;
  previousValue?: string;
  newValue?: string;
  performedBy: string;
  createdAt: string;
}

export type LeadHistory = HistoryRecord & { entityType: 'Lead' };
export type CompanyHistory = HistoryRecord & { entityType: 'Company' };
export type DealHistory = HistoryRecord & { entityType: 'Deal' };
export type Task = TaskItem;
export type Notification = NotificationItem;

export interface CustomerInteraction {
  id: string;
  entityType: 'Lead' | 'Company';
  entityId: string;
  contactId?: string;
  dealId?: string;
  channel: 'Call' | 'Email' | 'Meeting' | 'WhatsApp' | 'Note';
  direction: 'Inbound' | 'Outbound' | 'Internal';
  summary: string;
  occurredAt: string;
  performedBy: string;
}

export interface NotificationItem {
  id: string;
  recipientEmployeeId: string;
  category:
  | 'LeadAlert'
  | 'TaskReminder'
  | 'DealUpdate'
  | 'CapaUpdate'
  | 'SystemAnnouncement'
  | 'SecurityAlert'
  | 'PermissionChanged'
  | 'AccountChanged';
  isCritical: boolean;
  title: string;
  message: string;
  linkUrl?: string;
  isRead: boolean;
  readAt?: string;
  createdAt: string;
}

export interface SecurityAuditLog {
  id: string;
  actorId: string;
  action: string;
  targetCollection: string;
  targetId: string;
  previousValue?: string;
  newValue?: string;
  createdAt: string;
}
