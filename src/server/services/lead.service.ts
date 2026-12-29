import crypto from "crypto";
import mongoose, { Types } from "mongoose";
import { hashToken } from "@/server/auth/tokens";
import { AuthContext } from "@/server/auth/withAuth";
import {
  AuthAccount,
  Company,
  Contact,
  CustomerInteraction,
  Deal,
  Employee,
  ILeadDocument,
  Lead,
  LeadHistory,
  LeadStatus,
  Pipeline,
  PipelineStage,
  Task,
  Workspace,
} from "@/server/models";
import {
  assertAllowedEmployeeFilter,
  buildScopeFilter,
  getScopedRecordOrThrow,
  requireAction,
} from "@/server/rbac";
import { createNotification } from "@/server/services/notification.service";
import { writeAuditLog } from "@/server/utils/audit";
import { buildDiff } from "@/server/utils/diff";
import {
  AppError,
  ConflictError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "@/server/utils/errors";
import {
  appendCompanyHistory,
  appendDealHistory,
  appendLeadHistory,
} from "@/server/utils/history";
import { updateWithVersion } from "@/server/utils/optimisticUpdate";
import { PaginationParams } from "@/server/utils/pagination";
import { withTransaction } from "@/server/utils/transaction";
import {
  ConvertLeadInput,
  CreateLeadInput,
  normalizePhoneNumber,
  PublicLeadInput,
  UpdateLeadInput,
} from "@/server/validators/lead";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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

async function assertUniqueActiveLead(
  workspaceId: string | Types.ObjectId,
  emailAddress?: string,
  phoneNumber?: string,
  excludeLeadId?: string
): Promise<void> {
  const orConditions: Record<string, unknown>[] = [];
  if (emailAddress) orConditions.push({ emailAddress });
  if (phoneNumber) orConditions.push({ phoneNumber });
  if (orConditions.length === 0) return;

  const query: Record<string, unknown> = {
    workspaceId,
    isArchived: false,
    $or: orConditions,
  };
  if (excludeLeadId) {
    query._id = { $ne: excludeLeadId };
  }

  const existing = await Lead.findOne(query).lean();
  if (existing) {
    throw new ConflictError("An active lead with this email or phone number already exists");
  }
}

const SORT_FIELDS: Record<string, string> = {
  createdAt: "createdAt",
  updatedAt: "updatedAt",
  fullName: "fullName",
  leadStatus: "leadStatus",
};

function parseSort(sortParam?: string): Record<string, 1 | -1> {
  if (!sortParam) return { createdAt: -1 };
  const [field, dir] = sortParam.split(":");
  const mappedField = SORT_FIELDS[field] ?? "createdAt";
  const direction: 1 | -1 = dir === "asc" ? 1 : -1;
  return { [mappedField]: direction };
}

async function enrichLeadsWithAssigner(
  workspaceId: string,
  leads: ILeadDocument[]
) {
  if (leads.length === 0) return [];
  const assignerIds = Array.from(
    new Set(
      leads
        .map((l) => l.assignedBy?.toString())
        .filter((id): id is string => Boolean(id))
    )
  ).map((id) => new Types.ObjectId(id));

  const assigners =
    assignerIds.length > 0
      ? await Employee.find({ _id: { $in: assignerIds }, workspaceId })
          .select("_id fullName")
          .lean()
      : [];
  const assignerMap = new Map(
    assigners.map((e) => [e._id.toString(), e.fullName])
  );

  return leads.map((l) => {
    const rawId = l.assignedBy?.toString() ?? null;
    const fullName = rawId ? assignerMap.get(rawId) ?? null : null;
    return {
      ...l.toJSON(),
      assignedBy: rawId && fullName ? { id: rawId, fullName } : null,
      assignedAt: l.assignedAt ? l.assignedAt.toISOString() : null,
    };
  });
}

export async function listLeads(
  ctx: AuthContext,
  pagination: PaginationParams,
  filters: {
    search?: string;
    leadStatus?: LeadStatus;
    leadSource?: string;
    assignedEmployeeId?: string;
    isArchived?: boolean;
    sort?: string;
  }
) {
  requireAction(ctx, "Leads", "View");

  const scopeFilter = await buildScopeFilter(ctx, "Leads", {
    ownerField: "createdBy",
    assignedField: "assignedEmployeeId",
  });

  const query: Record<string, unknown> = {
    ...scopeFilter,
    isArchived: filters.isArchived ?? false,
  };

  if (filters.leadStatus) query.leadStatus = filters.leadStatus;
  if (filters.leadSource) query.leadSource = filters.leadSource;
  if (filters.assignedEmployeeId) {
    await assertAllowedEmployeeFilter(ctx, "Leads", filters.assignedEmployeeId);
    query.assignedEmployeeId = filters.assignedEmployeeId;
  }

  if (filters.search) {
    const regex = new RegExp(escapeRegex(filters.search), "i");
    query.$or = [
      { fullName: regex },
      { emailAddress: regex },
      { companyName: regex },
    ];
  }

  const sortObj = parseSort(filters.sort);

  const [rawItems, total] = await Promise.all([
    Lead.find(query).sort(sortObj).skip(pagination.skip).limit(pagination.limit),
    Lead.countDocuments(query),
  ]);

  const items = await enrichLeadsWithAssigner(ctx.workspaceId, rawItems);
  return { items, total };
}

export async function createLead(
  ctx: AuthContext,
  input: CreateLeadInput
): Promise<ILeadDocument> {
  requireAction(ctx, "Leads", "Create");

  const workspace = await Workspace.findById(ctx.workspaceId).lean();
  if (!workspace) {
    throw new NotFoundError("Workspace not found");
  }

  if (!workspace.leadSources.includes(input.leadSource)) {
    throw new ValidationError("leadSource is not configured for this workspace");
  }

  if (input.assignedEmployeeId) {
    requireAction(ctx, "Leads", "Assign");
    await assertActiveAssignee(ctx.workspaceId, input.assignedEmployeeId);
  }

  await assertUniqueActiveLead(ctx.workspaceId, input.emailAddress, input.phoneNumber);

  const hasAssignee = Boolean(input.assignedEmployeeId);
  const [lead] = await Lead.create([
    {
      workspaceId: ctx.workspaceId,
      fullName: input.fullName,
      emailAddress: input.emailAddress,
      phoneNumber: input.phoneNumber,
      companyName: input.companyName,
      serviceInterested: input.serviceInterested,
      leadSource: input.leadSource,
      leadStatus: input.leadStatus ?? "New",
      createdBy: ctx.employeeId,
      assignedEmployeeId: input.assignedEmployeeId ?? null,
      assignedBy: hasAssignee ? ctx.employeeId : null,
      assignedAt: hasAssignee ? new Date() : null,
      additionalNotes: input.additionalNotes,
    },
  ]);

  await appendLeadHistory({
    workspaceId: ctx.workspaceId,
    leadId: lead._id,
    actionType: "Created",
    newValue: {
      fullName: lead.fullName,
      emailAddress: lead.emailAddress,
      phoneNumber: lead.phoneNumber,
      leadSource: lead.leadSource,
      leadStatus: lead.leadStatus,
      assignedEmployeeId: lead.assignedEmployeeId?.toString() ?? null,
    },
    performedBy: ctx.employeeId,
  });

  if (input.assignedEmployeeId && input.assignedEmployeeId !== ctx.employeeId) {
    await createNotification({
      workspaceId: ctx.workspaceId,
      recipientEmployeeId: input.assignedEmployeeId,
      notificationType: "LeadAlert",
      severity: "Standard",
      title: "New Lead Assigned",
      message: `Lead "${lead.fullName}" has been assigned to you.`,
      linkUrl: `/leads/${lead._id.toString()}`,
    });
  }

  return lead;
}

async function findScopedLead(
  ctx: AuthContext,
  leadId: string
): Promise<ILeadDocument> {
  return getScopedRecordOrThrow(
    ctx,
    "Leads",
    Lead,
    leadId,
    { ownerField: "createdBy", assignedField: "assignedEmployeeId" },
    "Lead"
  );
}

export async function getLeadById(ctx: AuthContext, leadId: string) {
  requireAction(ctx, "Leads", "View");
  const lead = await findScopedLead(ctx, leadId);

  const [histories, linkedTasksCount, linkedInteractionsCount] = await Promise.all([
    LeadHistory.find({ workspaceId: ctx.workspaceId, leadId: lead._id })
      .sort({ createdAt: -1 })
      .limit(20),
    Task.countDocuments({
      workspaceId: ctx.workspaceId,
      relatedEntityType: "Lead",
      relatedEntityId: lead._id,
      isArchived: false,
    }),
    CustomerInteraction.countDocuments({
      workspaceId: ctx.workspaceId,
      entityType: "Lead",
      entityId: lead._id,
    }),
  ]);

  const [enrichedLead] = await enrichLeadsWithAssigner(ctx.workspaceId, [lead]);
  return {
    lead: enrichedLead,
    histories,
    counts: {
      tasks: linkedTasksCount,
      interactions: linkedInteractionsCount,
    },
  };
}

export async function updateLead(
  ctx: AuthContext,
  leadId: string,
  input: UpdateLeadInput
): Promise<ILeadDocument> {
  requireAction(ctx, "Leads", "Edit");
  const existing = await findScopedLead(ctx, leadId);

  const isConverted = existing.leadStatus === "Won" && existing.convertedAt != null;
  if (isConverted) {
    const hasNonNoteChanges =
      input.fullName !== undefined ||
      input.emailAddress !== undefined ||
      input.phoneNumber !== undefined ||
      input.companyName !== undefined ||
      input.serviceInterested !== undefined ||
      input.leadSource !== undefined ||
      input.leadStatus !== undefined ||
      input.assignedEmployeeId !== undefined;

    if (hasNonNoteChanges) {
      throw new ConflictError("Converted leads cannot be edited except additionalNotes");
    }
  }

  if (input.leadSource !== undefined) {
    const workspace = await Workspace.findById(ctx.workspaceId).lean();
    if (!workspace?.leadSources.includes(input.leadSource)) {
      throw new ValidationError("leadSource is not configured for this workspace");
    }
  }

  const nextAssignee =
    input.assignedEmployeeId !== undefined
      ? input.assignedEmployeeId
      : existing.assignedEmployeeId?.toString() ?? null;
  const assigneeChanged =
    input.assignedEmployeeId !== undefined &&
    nextAssignee !== (existing.assignedEmployeeId?.toString() ?? null);

  if (assigneeChanged) {
    requireAction(ctx, "Leads", "Assign");
    if (input.assignedEmployeeId) {
      await assertActiveAssignee(ctx.workspaceId, input.assignedEmployeeId);
    }
  }

  if (input.emailAddress !== undefined || input.phoneNumber !== undefined) {
    await assertUniqueActiveLead(
      ctx.workspaceId,
      input.emailAddress,
      input.phoneNumber,
      leadId
    );
  }

  const updateFields: Record<string, unknown> = {};
  if (input.fullName !== undefined) updateFields.fullName = input.fullName;
  if (input.emailAddress !== undefined) updateFields.emailAddress = input.emailAddress;
  if (input.phoneNumber !== undefined) updateFields.phoneNumber = input.phoneNumber;
  if (input.companyName !== undefined) updateFields.companyName = input.companyName ?? undefined;
  if (input.serviceInterested !== undefined) updateFields.serviceInterested = input.serviceInterested;
  if (input.leadSource !== undefined) updateFields.leadSource = input.leadSource;
  if (input.leadStatus !== undefined) updateFields.leadStatus = input.leadStatus;
  if (input.assignedEmployeeId !== undefined) {
    updateFields.assignedEmployeeId = input.assignedEmployeeId ?? null;
    if (assigneeChanged) {
      updateFields.assignedBy = input.assignedEmployeeId ? ctx.employeeId : null;
      updateFields.assignedAt = input.assignedEmployeeId ? new Date() : null;
    }
  }
  if (input.additionalNotes !== undefined) {
    updateFields.additionalNotes = input.additionalNotes ?? undefined;
  }

  const updated = await updateWithVersion<ILeadDocument>(
    Lead,
    { _id: leadId, workspaceId: ctx.workspaceId },
    input.expectedVersion,
    updateFields
  );

  const beforeObj = existing.toObject() as unknown as Record<string, unknown>;
  const afterObj = updated.toObject() as unknown as Record<string, unknown>;
  const { previousValue, newValue } = buildDiff(beforeObj, afterObj, [
    "fullName",
    "emailAddress",
    "phoneNumber",
    "companyName",
    "serviceInterested",
    "leadSource",
    "leadStatus",
    "assignedEmployeeId",
    "additionalNotes",
  ]);

  await appendLeadHistory({
    workspaceId: ctx.workspaceId,
    leadId: updated._id,
    actionType: "Updated",
    previousValue,
    newValue,
    performedBy: ctx.employeeId,
  });

  if (assigneeChanged && input.assignedEmployeeId && input.assignedEmployeeId !== ctx.employeeId) {
    await createNotification({
      workspaceId: ctx.workspaceId,
      recipientEmployeeId: input.assignedEmployeeId,
      notificationType: "LeadAlert",
      severity: "Standard",
      title: "Lead Assigned to You",
      message: `Lead "${updated.fullName}" has been assigned to you.`,
      linkUrl: `/leads/${updated._id.toString()}`,
    });
  }

  return updated;
}

export async function archiveLead(
  ctx: AuthContext,
  leadId: string
): Promise<ILeadDocument> {
  requireAction(ctx, "Leads", "Delete");
  const lead = await findScopedLead(ctx, leadId);

  if (lead.isArchived) {
    return lead;
  }

  lead.isArchived = true;
  lead.archivedAt = new Date();
  lead.archivedBy = new Types.ObjectId(ctx.employeeId);
  lead.version += 1;
  await lead.save();

  await Promise.all([
    appendLeadHistory({
      workspaceId: ctx.workspaceId,
      leadId: lead._id,
      actionType: "Archived",
      previousValue: { isArchived: false },
      newValue: { isArchived: true },
      performedBy: ctx.employeeId,
    }),
    writeAuditLog({
      ctx,
      action: "LEAD_ARCHIVED",
      targetCollection: "leads",
      targetId: lead._id,
    }),
  ]);

  return lead;
}

export async function restoreLead(
  ctx: AuthContext,
  leadId: string
): Promise<ILeadDocument> {
  requireAction(ctx, "Leads", "Delete");
  const lead = await findScopedLead(ctx, leadId);

  if (!lead.isArchived) {
    return lead;
  }

  await assertUniqueActiveLead(
    ctx.workspaceId,
    lead.emailAddress,
    lead.phoneNumber,
    leadId
  );

  lead.isArchived = false;
  lead.archivedAt = null;
  lead.archivedBy = null;
  lead.version += 1;
  await lead.save();

  await Promise.all([
    appendLeadHistory({
      workspaceId: ctx.workspaceId,
      leadId: lead._id,
      actionType: "Restored",
      previousValue: { isArchived: true },
      newValue: { isArchived: false },
      performedBy: ctx.employeeId,
    }),
    writeAuditLog({
      ctx,
      action: "LEAD_RESTORED",
      targetCollection: "leads",
      targetId: lead._id,
    }),
  ]);

  return lead;
}

export async function convertLead(
  ctx: AuthContext,
  leadId: string,
  input: ConvertLeadInput
) {
  requireAction(ctx, "Leads", "Edit");
  requireAction(ctx, "Customers", "Create");
  if (input.createDeal) {
    requireAction(ctx, "Deals", "Create");
  }

  const lead = await findScopedLead(ctx, leadId);

  if (lead.isArchived) {
    throw new ConflictError("Archived leads cannot be converted");
  }

  if (lead.convertedAt || lead.leadStatus === "Won") {
    throw new ConflictError("Lead has already been converted", undefined, "ALREADY_CONVERTED");
  }

  return withTransaction(async (session) => {
    const assigneeId = lead.assignedEmployeeId ?? new Types.ObjectId(ctx.employeeId);

    // 1. Company
    let company;
    if (input.company.mode === "existing") {
      company = await Company.findOne({
        _id: input.company.companyId,
        workspaceId: ctx.workspaceId,
        isArchived: false,
      }).session(session);
      if (!company) {
        throw new NotFoundError("Target company not found");
      }
    } else {
      const [createdCompany] = await Company.create(
        [
          {
            workspaceId: ctx.workspaceId,
            companyName: input.company.companyName,
            industry: input.company.industry,
            website: input.company.website,
            createdBy: ctx.employeeId,
            assignedEmployeeId: assigneeId,
          },
        ],
        { session, ordered: true }
      );
      company = createdCompany;

      await appendCompanyHistory(
        {
          workspaceId: ctx.workspaceId,
          companyId: company._id,
          actionType: "Created",
          newValue: {
            companyName: company.companyName,
            sourceLeadId: lead._id.toString(),
          },
          performedBy: ctx.employeeId,
        },
        session
      );
    }

    // 2. Contact
    const contactEmail = input.contact?.email ?? lead.emailAddress;
    const contactPhone = normalizePhoneNumber(input.contact?.phone) ?? lead.phoneNumber;
    const contactFullName = input.contact?.fullName ?? lead.fullName;

    if (contactEmail) {
      const dupContact = await Contact.findOne({
        workspaceId: ctx.workspaceId,
        email: contactEmail,
        isArchived: false,
      })
        .session(session)
        .lean();
      if (dupContact) {
        throw new ConflictError("A contact with this email already exists");
      }
    }

    const existingContactsCount = await Contact.countDocuments({
      workspaceId: ctx.workspaceId,
      companyId: company._id,
      isArchived: false,
    }).session(session);

    const [contact] = await Contact.create(
      [
        {
          workspaceId: ctx.workspaceId,
          fullName: contactFullName,
          email: contactEmail,
          phone: contactPhone,
          companyId: company._id,
          assignedEmployeeId: assigneeId,
          sourceLeadId: lead._id,
          isPrimary: existingContactsCount === 0,
          createdBy: ctx.employeeId,
        },
      ],
      { session, ordered: true }
    );

    // 3. Optional Deal
    let deal = null;
    if (input.createDeal && input.deal) {
      const pipeline = input.deal.pipelineId
        ? await Pipeline.findOne({
            _id: input.deal.pipelineId,
            workspaceId: ctx.workspaceId,
            isArchived: false,
          }).session(session)
        : await Pipeline.findOne({
            workspaceId: ctx.workspaceId,
            isDefault: true,
            isArchived: false,
          }).session(session);

      if (!pipeline) {
        throw new NotFoundError("Pipeline not found");
      }

      const stage = input.deal.dealStageId
        ? await PipelineStage.findOne({
            _id: input.deal.dealStageId,
            pipelineId: pipeline._id,
            workspaceId: ctx.workspaceId,
            isArchived: false,
          }).session(session)
        : await PipelineStage.findOne({
            pipelineId: pipeline._id,
            workspaceId: ctx.workspaceId,
            stageCategory: "Open",
            isArchived: false,
          })
            .sort({ stageOrder: 1 })
            .session(session);

      if (!stage) {
        throw new NotFoundError("Pipeline stage not found");
      }

      const [createdDeal] = await Deal.create(
        [
          {
            workspaceId: ctx.workspaceId,
            dealName: input.deal.dealName,
            companyId: company._id,
            contactId: contact._id,
            pipelineId: pipeline._id,
            dealStageId: stage._id,
            sourceLeadId: lead._id,
            serviceProduct: input.deal.serviceProduct ?? lead.serviceInterested,
            dealValue: mongoose.Types.Decimal128.fromString(
              String(input.deal.dealValue)
            ),
            expectedClosingDate: input.deal.expectedClosingDate
              ? new Date(input.deal.expectedClosingDate)
              : null,
            assignedEmployeeId: assigneeId,
            createdBy: ctx.employeeId,
            closureStatus: "Open",
          },
        ],
        { session, ordered: true }
      );
      deal = createdDeal;

      await appendDealHistory(
        {
          workspaceId: ctx.workspaceId,
          dealId: deal._id,
          eventType: "Created",
          toStageId: stage._id,
          newValue: {
            dealName: deal.dealName,
            dealValue: input.deal.dealValue,
            sourceLeadId: lead._id.toString(),
          },
          changedBy: ctx.employeeId,
        },
        session
      );
    }

    // 4. Update Lead
    const previousLeadStatus = lead.leadStatus;
    lead.leadStatus = "Won";
    lead.convertedAt = new Date();
    lead.convertedCompanyId = company._id;
    lead.convertedContactId = contact._id;
    lead.convertedDealId = deal?._id ?? null;
    lead.version += 1;
    await lead.save({ session });

    await appendLeadHistory(
      {
        workspaceId: ctx.workspaceId,
        leadId: lead._id,
        actionType: "Converted",
        previousValue: { leadStatus: previousLeadStatus },
        newValue: {
          convertedCompanyId: company._id.toString(),
          convertedContactId: contact._id.toString(),
          convertedDealId: deal?._id.toString() ?? null,
        },
        performedBy: ctx.employeeId,
      },
      session
    );

    await writeAuditLog(
      {
        ctx,
        action: "LEAD_CONVERTED",
        targetCollection: "leads",
        targetId: lead._id,
        newValue: {
          companyId: company._id.toString(),
          contactId: contact._id.toString(),
          dealId: deal?._id.toString() ?? null,
        },
      },
      session
    );

    return {
      lead,
      company,
      contact,
      deal,
    };
  });
}

// Simple in-memory rate limit: 30 req/min per IP+workspaceSlug
const PUBLIC_RATE_LIMIT_MAX = 30;
const PUBLIC_RATE_LIMIT_WINDOW_MS = 60 * 1000;
const publicRateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkPublicRateLimit(key: string): void {
  const now = Date.now();
  const entry = publicRateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    publicRateLimitMap.set(key, {
      count: 1,
      resetAt: now + PUBLIC_RATE_LIMIT_WINDOW_MS,
    });
    return;
  }

  if (entry.count >= PUBLIC_RATE_LIMIT_MAX) {
    throw new AppError("RATE_LIMITED", "Too many requests. Please try again later.", 429);
  }
  entry.count += 1;
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function ingestPublicLead(
  workspaceSlug: string | null,
  apiKey: string | null,
  clientIp: string,
  input: PublicLeadInput
): Promise<ILeadDocument> {
  if (!workspaceSlug || !apiKey) {
    throw new UnauthorizedError("Missing webhook credentials");
  }

  const slug = workspaceSlug.trim().toLowerCase();
  checkPublicRateLimit(`${clientIp}:${slug}`);

  const workspace = await Workspace.findOne({ slug }).lean();
  if (!workspace || !workspace.leadWebhookKeyHash) {
    throw new UnauthorizedError("Invalid webhook credentials");
  }

  const providedHash = hashToken(apiKey);
  if (!timingSafeHexEqual(providedHash, workspace.leadWebhookKeyHash)) {
    throw new UnauthorizedError("Invalid webhook credentials");
  }

  await assertUniqueActiveLead(workspace._id, input.emailAddress, input.phoneNumber);

  const intakeId = workspace.leadIntakeEmployeeId ?? workspace.ownerEmployeeId;
  if (!intakeId) {
    throw new ValidationError("Workspace has no lead intake employee configured");
  }

  const [lead] = await Lead.create([
    {
      workspaceId: workspace._id,
      fullName: input.fullName,
      emailAddress: input.emailAddress,
      phoneNumber: input.phoneNumber,
      companyName: input.companyName,
      serviceInterested: input.serviceInterested,
      leadSource: "Website",
      leadStatus: "New",
      createdBy: intakeId,
      assignedEmployeeId: intakeId,
      assignedBy: null,
      assignedAt: new Date(),
      additionalNotes: input.additionalNotes,
    },
  ]);

  await appendLeadHistory({
    workspaceId: workspace._id,
    leadId: lead._id,
    actionType: "Created",
    newValue: { via: "PublicWebhook", leadSource: "Website" },
    performedBy: intakeId,
  });

  await createNotification({
    workspaceId: workspace._id,
    recipientEmployeeId: intakeId,
    notificationType: "LeadAlert",
    severity: "Standard",
    title: "New Website Lead",
    message: `New lead "${lead.fullName}" submitted via Website intake.`,
    linkUrl: `/leads/${lead._id.toString()}`,
  });

  return lead;
}
