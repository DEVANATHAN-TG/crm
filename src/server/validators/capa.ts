import { z } from "zod";

const objectIdString = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid ID format");

const isoDateString = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid date format");

const notPastDateString = isoDateString.refine((val) => {
  const parsed = new Date(val);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  return parsed.getTime() >= startOfToday.getTime();
}, "Needed by date cannot be in the past");

export const issueCategoryEnum = z.enum([
  "Domain",
  "HostingServer",
  "SSL",
  "Email",
  "Bug",
  "Performance",
  "Other",
]);

export const changeRequestTypeEnum = z.enum([
  "ContentUpdate",
  "DesignChange",
  "NewFeature",
  "Configuration",
  "Integration",
  "Other",
]);

export const issueSeverityEnum = z.enum(["Low", "Medium", "High", "Critical"]);
export const changePriorityEnum = z.enum(["Low", "Normal", "High", "Urgent"]);

export const issueStatusEnum = z.enum([
  "Open",
  "Triaged",
  "InProgress",
  "Resolved",
  "Closed",
  "Reopened",
  "Submitted",
  "UnderReview",
  "Approved",
  "Rejected",
  "Completed",
]);

export const issueChannelEnum = z.enum([
  "Call",
  "Email",
  "Meeting",
  "WhatsApp",
  "Portal",
  "Other",
]);

const createCommonShape = {
  title: z.string().trim().min(1, "Summary is required").max(200),
  description: z.string().trim().min(1, "Description is required").max(5000),
  companyId: objectIdString,
  contactId: objectIdString.optional().nullable(),
  dealId: objectIdString.optional().nullable(),
  serviceType: z.string().trim().max(30).optional(),
  channel: issueChannelEnum.default("Email"),
  assignedEmployeeId: objectIdString.optional().nullable(),
  reportedAt: isoDateString.optional(),
};

export const createIssueRequestSchema = z
  .object({
    ...createCommonShape,
    requestType: z.literal("Issue"),
    category: issueCategoryEnum,
    severity: issueSeverityEnum,
    affectedUrl: z.string().trim().max(500).optional().nullable(),
    occurredAt: isoDateString.optional().nullable(),
  })
  .strict();

export const createChangeRequestSchema = z
  .object({
    ...createCommonShape,
    requestType: z.literal("ChangeRequest"),
    changeType: changeRequestTypeEnum,
    priority: changePriorityEnum,
    neededByDate: notPastDateString.optional().nullable(),
    billable: z.boolean().optional(),
    estimatedHours: z.number().min(0).max(10000).optional().nullable(),
  })
  .strict();

export const createIssueSchema = z.discriminatedUnion("requestType", [
  createIssueRequestSchema,
  createChangeRequestSchema,
]);

export const updateIssueSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().min(1).max(5000).optional(),
  contactId: objectIdString.optional().nullable(),
  dealId: objectIdString.optional().nullable(),
  serviceType: z.string().trim().min(1).max(30).optional(),
  // Issue-specific
  category: issueCategoryEnum.optional(),
  severity: issueSeverityEnum.optional(),
  affectedUrl: z.string().trim().max(500).optional().nullable(),
  occurredAt: isoDateString.optional().nullable(),
  // CR-specific
  changeType: changeRequestTypeEnum.optional(),
  priority: changePriorityEnum.optional(),
  neededByDate: isoDateString.optional().nullable(),
  billable: z.boolean().optional(),
  estimatedHours: z.number().min(0).max(10000).optional().nullable(),
  rejectionReason: z.string().trim().max(2000).optional().nullable(),
  // Common
  status: issueStatusEnum.optional(),
  channel: issueChannelEnum.optional(),
  assignedEmployeeId: objectIdString.optional().nullable(),
  resolutionNotes: z.string().trim().max(5000).optional().nullable(),
  expectedVersion: z.number().int().min(0),
});

export const linkCapaSchema = z.object({
  capaId: objectIdString,
});

export const capaRootCauseCategoryEnum = z.enum([
  "Code",
  "Config",
  "HostingProvider",
  "ThirdParty",
  "Process",
  "Training",
  "Design",
  "Other",
]);

export const capaStatusEnum = z.enum([
  "Open",
  "RootCauseAnalysis",
  "ActionPlanned",
  "InProgress",
  "Verification",
  "Closed",
  "Cancelled",
]);

export const capaEffectivenessResultEnum = z.enum([
  "Effective",
  "NotEffective",
]);

export const capaActionTypeEnum = z.enum(["Corrective", "Preventive"]);

export const capaActionStatusEnum = z.enum([
  "Pending",
  "InProgress",
  "Done",
  "Cancelled",
]);

export const createCapaSchema = z.object({
  title: z.string().trim().min(1, "CAPA title is required").max(200),
  serviceType: z.string().trim().min(1, "Service type is required").max(30),
  category: issueCategoryEnum,
  problemStatement: z.string().trim().min(1, "Problem statement is required").max(5000),
  severity: issueSeverityEnum,
  ownerEmployeeId: objectIdString.optional(),
  targetDate: isoDateString.optional().nullable(),
  issueIds: z.array(objectIdString).optional(),
});

export const updateCapaSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  serviceType: z.string().trim().min(1).max(30).optional(),
  category: issueCategoryEnum.optional(),
  problemStatement: z.string().trim().min(1).max(5000).optional(),
  rootCause: z.string().trim().max(5000).optional().nullable(),
  rootCauseCategory: capaRootCauseCategoryEnum.optional().nullable(),
  severity: issueSeverityEnum.optional(),
  status: capaStatusEnum.optional(),
  ownerEmployeeId: objectIdString.optional(),
  targetDate: isoDateString.optional().nullable(),
  verificationDays: z.number().int().min(1).max(365).optional(),
  effectivenessCheck: z
    .object({
      dueAt: isoDateString.optional().nullable(),
      result: capaEffectivenessResultEnum.optional().nullable(),
      notes: z.string().trim().max(5000).optional().nullable(),
    })
    .optional(),
  reason: z.string().trim().max(1000).optional(),
  expectedVersion: z.number().int().min(0),
});

export const createCapaActionSchema = z.object({
  actionType: capaActionTypeEnum,
  description: z.string().trim().min(1, "Action description is required").max(2000),
  assignedEmployeeId: objectIdString,
  dueAt: isoDateString,
  notes: z.string().trim().max(2000).optional(),
});

export const updateCapaActionSchema = z.object({
  actionType: capaActionTypeEnum.optional(),
  description: z.string().trim().min(1).max(2000).optional(),
  assignedEmployeeId: objectIdString.optional(),
  dueAt: isoDateString.optional(),
  status: capaActionStatusEnum.optional(),
  notes: z.string().trim().max(2000).optional().nullable(),
  expectedVersion: z.number().int().min(0).optional(),
});

export type CreateIssueInput = z.infer<typeof createIssueSchema>;
export type UpdateIssueInput = z.infer<typeof updateIssueSchema>;
export type LinkCapaInput = z.infer<typeof linkCapaSchema>;
export type CreateCapaInput = z.infer<typeof createCapaSchema>;
export type UpdateCapaInput = z.infer<typeof updateCapaSchema>;
export type CreateCapaActionInput = z.infer<typeof createCapaActionSchema>;
export type UpdateCapaActionInput = z.infer<typeof updateCapaActionSchema>;
