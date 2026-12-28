export {
  Workspace,
  DEFAULT_SERVICE_TYPES,
  type IWorkspace,
  type IWorkspaceDocument,
} from "./Workspace";
export {
  Employee,
  type IEmployee,
  type IEmployeeDocument,
  type INotificationPreferences,
} from "./Employee";
export {
  AuthAccount,
  type IAuthAccount,
  type IAuthAccountDocument,
  type AccountStatus,
} from "./AuthAccount";
export {
  UserPermission,
  type IUserPermission,
  type IUserPermissionDocument,
} from "./UserPermission";
export {
  ReportingHierarchy,
  type IReportingHierarchy,
  type IReportingHierarchyDocument,
} from "./ReportingHierarchy";
export {
  SecurityAuditLog,
  type ISecurityAuditLog,
  type ISecurityAuditLogDocument,
} from "./SecurityAuditLog";
export { Lead, type ILead, type ILeadDocument, type LeadStatus } from "./Lead";
export {
  LeadHistory,
  type ILeadHistory,
  type ILeadHistoryDocument,
} from "./LeadHistory";
export { Company, type ICompany, type ICompanyDocument } from "./Company";
export {
  CompanyHistory,
  type ICompanyHistory,
  type ICompanyHistoryDocument,
} from "./CompanyHistory";
export { Contact, type IContact, type IContactDocument } from "./Contact";
export { Pipeline, type IPipeline, type IPipelineDocument } from "./Pipeline";
export {
  PipelineStage,
  type IPipelineStage,
  type IPipelineStageDocument,
  type StageCategory,
} from "./PipelineStage";
export {
  Deal,
  type IDeal,
  type IDealDocument,
  type ClosureStatus,
} from "./Deal";
export {
  DealHistory,
  type IDealHistory,
  type IDealHistoryDocument,
} from "./DealHistory";
export {
  Task,
  type ITask,
  type ITaskDocument,
  type TaskType,
  type TaskRelatedEntityType,
  type TaskPriority,
  type TaskStatus,
} from "./Task";
export {
  CustomerInteraction,
  type ICustomerInteraction,
  type ICustomerInteractionDocument,
  type InteractionEntityType,
  type InteractionChannel,
  type InteractionDirection,
} from "./CustomerInteraction";
export {
  Notification,
  type INotification,
  type INotificationDocument,
  type NotificationType,
  type NotificationSeverity,
} from "./Notification";
export {
  Counter,
  type ICounter,
  type ICounterDocument,
} from "./Counter";
export {
  SupportIssue,
  SUPPORT_ISSUE_CATEGORIES,
  CHANGE_REQUEST_TYPES,
  SUPPORT_ISSUE_REQUEST_TYPES,
  SUPPORT_ISSUE_STATUSES,
  type ISupportIssue,
  type ISupportIssueDocument,
  type SupportIssueRequestType,
  type SupportIssueCategory,
  type ChangeRequestType,
  type SupportIssueSeverity,
  type ChangeRequestPriority,
  type SupportIssueStatus,
  type SupportIssueChannel,
} from "./SupportIssue";
export {
  Capa,
  type ICapa,
  type ICapaDocument,
  type CapaRootCauseCategory,
  type CapaStatus,
  type CapaEffectivenessResult,
  type ICapaEffectivenessCheck,
} from "./Capa";
export {
  CapaAction,
  type ICapaAction,
  type ICapaActionDocument,
  type CapaActionType,
  type CapaActionStatus,
} from "./CapaAction";
export {
  CapaHistory,
  type ICapaHistory,
  type ICapaHistoryDocument,
} from "./CapaHistory";
