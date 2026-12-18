import mongoose, { Types } from "mongoose";
import { AuthContext } from "@/server/auth/withAuth";
import {
  AuthAccount,
  ClosureStatus,
  Company,
  Contact,
  Deal,
  DealHistory,
  Employee,
  IDealDocument,
  Pipeline,
  PipelineStage,
} from "@/server/models";
import { buildScopeFilter, requireAction } from "@/server/rbac";
import { createNotification } from "@/server/services/notification.service";
import { writeAuditLog } from "@/server/utils/audit";
import { buildDiff } from "@/server/utils/diff";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/server/utils/errors";
import { appendDealHistory } from "@/server/utils/history";
import { updateWithVersion } from "@/server/utils/optimisticUpdate";
import { PaginationParams } from "@/server/utils/pagination";
import { withTransaction } from "@/server/utils/transaction";
import {
  CreateDealInput,
  MoveDealStageInput,
  UpdateDealInput,
} from "@/server/validators/deal";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function assertValidObjectId(id: string, label = "ID"): void {
  if (!Types.ObjectId.isValid(id)) {
    throw new ValidationError(`Invalid ${label}`);
  }
}

function decimalToNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  return Number(value.toString());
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

async function findScopedDeal(
  ctx: AuthContext,
  dealId: string
): Promise<IDealDocument> {
  assertValidObjectId(dealId, "dealId");

  const exists = await Deal.findOne({
    _id: dealId,
    workspaceId: ctx.workspaceId,
  });
  if (!exists) {
    throw new NotFoundError("Deal not found");
  }

  const scopeFilter = await buildScopeFilter(ctx, "Deals", {
    ownerField: "createdBy",
    assignedField: "assignedEmployeeId",
  });
  const scoped = await Deal.findOne({ ...scopeFilter, _id: dealId });
  if (!scoped) {
    throw new ForbiddenError("You do not have permission to access this deal");
  }

  return scoped;
}

async function getStageColumnTotals(
  ctx: AuthContext,
  pipelineId: Types.ObjectId | string,
  stageIds: (Types.ObjectId | string)[]
): Promise<Record<string, { count: number; totalValue: number }>> {
  const scopeFilter = await buildScopeFilter(ctx, "Deals", {
    ownerField: "createdBy",
    assignedField: "assignedEmployeeId",
  });

  const objectStageIds = stageIds.map((id) =>
    typeof id === "string" ? new Types.ObjectId(id) : id
  );

  const stats = await Deal.aggregate<{
    _id: Types.ObjectId;
    count: number;
    totalValue: Types.Decimal128;
  }>([
    {
      $match: {
        ...scopeFilter,
        pipelineId: typeof pipelineId === "string" ? new Types.ObjectId(pipelineId) : pipelineId,
        dealStageId: { $in: objectStageIds },
        isArchived: false,
      },
    },
    {
      $group: {
        _id: "$dealStageId",
        count: { $sum: 1 },
        totalValue: { $sum: "$dealValue" },
      },
    },
  ]);

  const result: Record<string, { count: number; totalValue: number }> = {};
  for (const id of objectStageIds) {
    result[id.toString()] = { count: 0, totalValue: 0 };
  }
  for (const s of stats) {
    result[s._id.toString()] = {
      count: s.count,
      totalValue: decimalToNumber(s.totalValue),
    };
  }

  return result;
}

export async function listDeals(
  ctx: AuthContext,
  pagination: PaginationParams,
  filters: {
    pipelineId?: string;
    dealStageId?: string;
    closureStatus?: ClosureStatus;
    assignedEmployeeId?: string;
    companyId?: string;
    search?: string;
    isArchived?: boolean;
  }
): Promise<{ items: IDealDocument[]; total: number }> {
  requireAction(ctx, "Deals", "View");

  const scopeFilter = await buildScopeFilter(ctx, "Deals", {
    ownerField: "createdBy",
    assignedField: "assignedEmployeeId",
  });

  const query: Record<string, unknown> = {
    ...scopeFilter,
    isArchived: filters.isArchived ?? false,
  };

  if (filters.pipelineId) {
    assertValidObjectId(filters.pipelineId, "pipelineId");
    query.pipelineId = filters.pipelineId;
  }
  if (filters.dealStageId) {
    assertValidObjectId(filters.dealStageId, "dealStageId");
    query.dealStageId = filters.dealStageId;
  }
  if (filters.closureStatus) {
    query.closureStatus = filters.closureStatus;
  }
  if (filters.assignedEmployeeId) {
    assertValidObjectId(filters.assignedEmployeeId, "assignedEmployeeId");
    query.assignedEmployeeId = filters.assignedEmployeeId;
  }
  if (filters.companyId) {
    assertValidObjectId(filters.companyId, "companyId");
    query.companyId = filters.companyId;
  }
  if (filters.search) {
    const regex = new RegExp(escapeRegex(filters.search), "i");
    query.$or = [{ dealName: regex }, { serviceProduct: regex }];
  }

  const [items, total] = await Promise.all([
    Deal.find(query)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit),
    Deal.countDocuments(query),
  ]);

  return { items, total };
}

export async function getDealsBoard(ctx: AuthContext, pipelineId?: string) {
  requireAction(ctx, "Deals", "View");

  if (pipelineId) {
    assertValidObjectId(pipelineId, "pipelineId");
  }

  const pipeline = pipelineId
    ? await Pipeline.findOne({
        _id: pipelineId,
        workspaceId: ctx.workspaceId,
        isArchived: false,
      }).lean()
    : await Pipeline.findOne({
        workspaceId: ctx.workspaceId,
        isDefault: true,
        isArchived: false,
      }).lean();

  if (!pipeline) {
    throw new NotFoundError("Pipeline not found");
  }

  const stages = await PipelineStage.find({
    workspaceId: ctx.workspaceId,
    pipelineId: pipeline._id,
    isArchived: false,
  })
    .sort({ stageOrder: 1 })
    .lean();

  const scopeFilter = await buildScopeFilter(ctx, "Deals", {
    ownerField: "createdBy",
    assignedField: "assignedEmployeeId",
  });

  const stageIds = stages.map((s) => s._id);

  const [deals, columnTotals] = await Promise.all([
    Deal.find({
      ...scopeFilter,
      pipelineId: pipeline._id,
      isArchived: false,
    }).sort({ createdAt: -1 }),
    getStageColumnTotals(ctx, pipeline._id, stageIds),
  ]);

  const dealsByStage = new Map<string, ReturnType<IDealDocument["toJSON"]>[]>();
  for (const deal of deals) {
    const sId = deal.dealStageId.toString();
    const list = dealsByStage.get(sId) ?? [];
    list.push(deal.toJSON());
    dealsByStage.set(sId, list);
  }

  const columns = stages.map((stage) => {
    const sId = stage._id.toString();
    return {
      stage: {
        id: sId,
        stageName: stage.stageName,
        stageOrder: stage.stageOrder,
        stageCategory: stage.stageCategory,
        probability: stage.probability,
      },
      deals: dealsByStage.get(sId) ?? [],
      totals: columnTotals[sId] ?? { count: 0, totalValue: 0 },
    };
  });

  return {
    pipeline: {
      id: pipeline._id.toString(),
      pipelineName: pipeline.pipelineName,
      isDefault: pipeline.isDefault,
    },
    columns,
  };
}

export async function createDeal(
  ctx: AuthContext,
  input: CreateDealInput
): Promise<IDealDocument> {
  requireAction(ctx, "Deals", "Create");

  const [company, contact] = await Promise.all([
    Company.findOne({
      _id: input.companyId,
      workspaceId: ctx.workspaceId,
      isArchived: false,
    }).lean(),
    Contact.findOne({
      _id: input.contactId,
      workspaceId: ctx.workspaceId,
      isArchived: false,
    }).lean(),
  ]);

  if (!company) {
    throw new NotFoundError("Active company not found in this workspace");
  }
  if (!contact) {
    throw new NotFoundError("Active contact not found in this workspace");
  }
  if (contact.companyId?.toString() !== company._id.toString()) {
    throw new ValidationError("Contact does not belong to the specified company");
  }

  const pipeline = input.pipelineId
    ? await Pipeline.findOne({
        _id: input.pipelineId,
        workspaceId: ctx.workspaceId,
        isArchived: false,
      }).lean()
    : await Pipeline.findOne({
        workspaceId: ctx.workspaceId,
        isDefault: true,
        isArchived: false,
      }).lean();

  if (!pipeline) {
    throw new NotFoundError("Pipeline not found");
  }

  const stage = input.dealStageId
    ? await PipelineStage.findOne({
        _id: input.dealStageId,
        pipelineId: pipeline._id,
        workspaceId: ctx.workspaceId,
        isArchived: false,
      }).lean()
    : await PipelineStage.findOne({
        pipelineId: pipeline._id,
        workspaceId: ctx.workspaceId,
        stageCategory: "Open",
        isArchived: false,
      })
        .sort({ stageOrder: 1 })
        .lean();

  if (!stage) {
    throw new ValidationError("Valid active stage not found in the selected pipeline");
  }

  if (stage.stageCategory === "Lost" && !input.lostReason?.trim()) {
    throw new ValidationError("lostReason is required when creating a deal in a Lost stage");
  }

  if (input.assignedEmployeeId) {
    requireAction(ctx, "Deals", "Assign");
    await assertActiveAssignee(ctx.workspaceId, input.assignedEmployeeId);
  }

  const isClosed = stage.stageCategory === "Won" || stage.stageCategory === "Lost";

  const [deal] = await Deal.create([
    {
      workspaceId: ctx.workspaceId,
      dealName: input.dealName,
      companyId: company._id,
      contactId: contact._id,
      pipelineId: pipeline._id,
      dealStageId: stage._id,
      sourceLeadId: input.sourceLeadId ?? null,
      serviceProduct: input.serviceProduct,
      dealValue: mongoose.Types.Decimal128.fromString(input.dealValue),
      expectedClosingDate: new Date(input.expectedClosingDate),
      assignedEmployeeId: input.assignedEmployeeId ?? null,
      createdBy: ctx.employeeId,
      closureStatus: stage.stageCategory,
      lostReason: stage.stageCategory === "Lost" ? input.lostReason!.trim() : null,
      closedAt: isClosed ? new Date() : null,
    },
  ]);

  await Promise.all([
    appendDealHistory({
      workspaceId: ctx.workspaceId,
      dealId: deal._id,
      eventType: "Created",
      toStageId: stage._id,
      newValue: {
        dealName: deal.dealName,
        dealValue: Number(input.dealValue),
        closureStatus: deal.closureStatus,
      },
      changedBy: ctx.employeeId,
    }),
    writeAuditLog({
      ctx,
      action: "DEAL_CREATED",
      targetCollection: "deals",
      targetId: deal._id,
      newValue: { dealName: deal.dealName },
    }),
  ]);

  if (input.assignedEmployeeId && input.assignedEmployeeId !== ctx.employeeId) {
    await createNotification({
      workspaceId: ctx.workspaceId,
      recipientEmployeeId: input.assignedEmployeeId,
      notificationType: "DealUpdate",
      severity: "Standard",
      title: "New Deal Assigned",
      message: `Deal "${deal.dealName}" has been assigned to you.`,
      linkUrl: `/deals/${deal._id.toString()}`,
    });
  }

  return deal;
}

export async function getDealById(ctx: AuthContext, dealId: string) {
  requireAction(ctx, "Deals", "View");
  const deal = await findScopedDeal(ctx, dealId);

  const [company, contact, stage, pipeline, histories] = await Promise.all([
    Company.findById(deal.companyId).select("companyName industry").lean(),
    deal.contactId
      ? Contact.findById(deal.contactId).select("fullName email phone").lean()
      : Promise.resolve(null),
    PipelineStage.findById(deal.dealStageId)
      .select("stageName stageOrder stageCategory probability")
      .lean(),
    Pipeline.findById(deal.pipelineId).select("pipelineName").lean(),
    DealHistory.find({ workspaceId: ctx.workspaceId, dealId: deal._id })
      .sort({ createdAt: -1 })
      .limit(30),
  ]);

  return {
    deal,
    company,
    contact,
    stage,
    pipeline,
    histories,
  };
}

export async function updateDeal(
  ctx: AuthContext,
  dealId: string,
  input: UpdateDealInput
): Promise<IDealDocument> {
  requireAction(ctx, "Deals", "Edit");
  const existing = await findScopedDeal(ctx, dealId);

  const targetCompanyId = input.companyId ?? existing.companyId.toString();
  const targetContactId = input.contactId ?? existing.contactId?.toString();

  if (input.companyId) {
    const company = await Company.findOne({
      _id: input.companyId,
      workspaceId: ctx.workspaceId,
      isArchived: false,
    }).lean();
    if (!company) {
      throw new NotFoundError("Target company not found or archived");
    }
  }

  if (input.contactId || input.companyId) {
    if (targetContactId) {
      const contact = await Contact.findOne({
        _id: targetContactId,
        workspaceId: ctx.workspaceId,
        isArchived: false,
      }).lean();
      if (!contact || contact.companyId?.toString() !== targetCompanyId) {
        throw new ValidationError("Contact must be active and belong to the deal company");
      }
    }
  }

  if (input.pipelineId && input.pipelineId !== existing.pipelineId.toString()) {
    if (!input.dealStageId) {
      throw new ValidationError("Changing pipeline requires providing a valid dealStageId");
    }
    const pipeline = await Pipeline.findOne({
      _id: input.pipelineId,
      workspaceId: ctx.workspaceId,
      isArchived: false,
    }).lean();
    if (!pipeline) {
      throw new NotFoundError("Target pipeline not found or archived");
    }
  }

  const targetPipelineId = input.pipelineId ?? existing.pipelineId.toString();
  if (input.dealStageId) {
    const stage = await PipelineStage.findOne({
      _id: input.dealStageId,
      pipelineId: targetPipelineId,
      workspaceId: ctx.workspaceId,
      isArchived: false,
    }).lean();
    if (!stage) {
      throw new ValidationError("dealStageId must be an active stage in the deal pipeline");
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
    requireAction(ctx, "Deals", "Assign");
    if (input.assignedEmployeeId) {
      await assertActiveAssignee(ctx.workspaceId, input.assignedEmployeeId);
    }
  }

  const updateFields: Record<string, unknown> = {};
  if (input.dealName !== undefined) updateFields.dealName = input.dealName;
  if (input.companyId !== undefined) updateFields.companyId = input.companyId;
  if (input.contactId !== undefined) updateFields.contactId = input.contactId;
  if (input.pipelineId !== undefined) updateFields.pipelineId = input.pipelineId;
  if (input.dealStageId !== undefined) updateFields.dealStageId = input.dealStageId;
  if (input.serviceProduct !== undefined) updateFields.serviceProduct = input.serviceProduct;
  if (input.dealValue !== undefined) {
    updateFields.dealValue = mongoose.Types.Decimal128.fromString(input.dealValue);
  }
  if (input.expectedClosingDate !== undefined) {
    updateFields.expectedClosingDate = new Date(input.expectedClosingDate);
  }
  if (input.assignedEmployeeId !== undefined) {
    updateFields.assignedEmployeeId = input.assignedEmployeeId ?? null;
  }

  const updated = await updateWithVersion<IDealDocument>(
    Deal,
    { _id: dealId, workspaceId: ctx.workspaceId },
    input.expectedVersion,
    updateFields
  );

  const beforeObj = existing.toObject() as unknown as Record<string, unknown>;
  const afterObj = updated.toObject() as unknown as Record<string, unknown>;
  const { previousValue, newValue } = buildDiff(beforeObj, afterObj, [
    "dealName",
    "companyId",
    "contactId",
    "pipelineId",
    "dealStageId",
    "serviceProduct",
    "dealValue",
    "expectedClosingDate",
    "assignedEmployeeId",
  ]);

  await Promise.all([
    appendDealHistory({
      workspaceId: ctx.workspaceId,
      dealId: updated._id,
      eventType: "Updated",
      previousValue,
      newValue,
      changedBy: ctx.employeeId,
    }),
    writeAuditLog({
      ctx,
      action: "DEAL_UPDATED",
      targetCollection: "deals",
      targetId: updated._id,
      previousValue,
      newValue,
    }),
  ]);

  if (assigneeChanged && input.assignedEmployeeId && input.assignedEmployeeId !== ctx.employeeId) {
    await createNotification({
      workspaceId: ctx.workspaceId,
      recipientEmployeeId: input.assignedEmployeeId,
      notificationType: "DealUpdate",
      severity: "Standard",
      title: "Deal Assigned to You",
      message: `Deal "${updated.dealName}" has been assigned to you.`,
      linkUrl: `/deals/${updated._id.toString()}`,
    });
  }

  return updated;
}

export async function moveDealStage(
  ctx: AuthContext,
  dealId: string,
  input: MoveDealStageInput
) {
  requireAction(ctx, "Deals", "Edit");
  const deal = await findScopedDeal(ctx, dealId);

  if (deal.isArchived) {
    throw new ConflictError("Cannot move stage of an archived deal");
  }

  const targetStage = await PipelineStage.findOne({
    _id: input.dealStageId,
    pipelineId: deal.pipelineId,
    workspaceId: ctx.workspaceId,
    isArchived: false,
  }).lean();

  if (!targetStage) {
    throw new ValidationError("Target stage is not active in this deal's pipeline");
  }

  if (deal.closureStatus !== "Open" && targetStage.stageCategory === "Open") {
    throw new ConflictError(
      "Closed deals can only be moved back to an Open stage via /reopen"
    );
  }

  if (targetStage.stageCategory === "Lost" && !input.lostReason?.trim()) {
    throw new ValidationError("lostReason is required when moving a deal to a Lost stage");
  }

  const fromStageId = deal.dealStageId;
  const toStageId = targetStage._id;

  const updated = await withTransaction(async (session) => {
    const isClosed =
      targetStage.stageCategory === "Won" || targetStage.stageCategory === "Lost";

    const nextDeal = await Deal.findOneAndUpdate(
      { _id: deal._id, workspaceId: ctx.workspaceId },
      {
        $set: {
          dealStageId: toStageId,
          closureStatus: targetStage.stageCategory,
          closedAt: isClosed ? new Date() : null,
          lostReason:
            targetStage.stageCategory === "Lost" ? input.lostReason!.trim() : null,
        },
        $inc: { version: 1 },
      },
      { new: true, session }
    );

    if (!nextDeal) {
      throw new NotFoundError("Deal not found");
    }

    await appendDealHistory(
      {
        workspaceId: ctx.workspaceId,
        dealId: nextDeal._id,
        eventType: "StageChanged",
        fromStageId,
        toStageId,
        previousValue: { closureStatus: deal.closureStatus },
        newValue: {
          closureStatus: nextDeal.closureStatus,
          lostReason: nextDeal.lostReason,
        },
        changedBy: ctx.employeeId,
      },
      session
    );

    await writeAuditLog(
      {
        ctx,
        action: "DEAL_STAGE_CHANGED",
        targetCollection: "deals",
        targetId: nextDeal._id,
        previousValue: { dealStageId: fromStageId.toString() },
        newValue: { dealStageId: toStageId.toString(), closureStatus: nextDeal.closureStatus },
      },
      session
    );

    return nextDeal;
  });

  if (
    updated.assignedEmployeeId &&
    updated.assignedEmployeeId.toString() !== ctx.employeeId
  ) {
    await createNotification({
      workspaceId: ctx.workspaceId,
      recipientEmployeeId: updated.assignedEmployeeId,
      notificationType: "DealUpdate",
      severity: "Standard",
      title: "Deal Stage Updated",
      message: `Deal "${updated.dealName}" moved to "${targetStage.stageName}".`,
      linkUrl: `/deals/${updated._id.toString()}`,
    });
  }

  const columns = await getStageColumnTotals(ctx, deal.pipelineId, [
    fromStageId,
    toStageId,
  ]);

  return {
    deal: updated,
    columns,
  };
}

export async function reopenDeal(
  ctx: AuthContext,
  dealId: string,
  dealStageId: string
): Promise<IDealDocument> {
  // TODO: Confirm exact reopen authorization (Deals.Edit vs dedicated authority) with mentor
  requireAction(ctx, "Deals", "Edit");
  const deal = await findScopedDeal(ctx, dealId);

  if (deal.isArchived) {
    throw new ConflictError("Cannot reopen an archived deal");
  }

  if (deal.closureStatus === "Open") {
    throw new ConflictError("Deal is already open");
  }

  const targetStage = await PipelineStage.findOne({
    _id: dealStageId,
    pipelineId: deal.pipelineId,
    workspaceId: ctx.workspaceId,
    isArchived: false,
  }).lean();

  if (!targetStage || targetStage.stageCategory !== "Open") {
    throw new ValidationError("Reopen target stage must be an active Open-category stage");
  }

  const fromStageId = deal.dealStageId;
  const previousStatus = deal.closureStatus;

  deal.dealStageId = targetStage._id;
  deal.closureStatus = "Open";
  deal.closedAt = null;
  deal.lostReason = null;
  deal.version += 1;
  await deal.save();

  await Promise.all([
    appendDealHistory({
      workspaceId: ctx.workspaceId,
      dealId: deal._id,
      eventType: "Reopened",
      fromStageId,
      toStageId: targetStage._id,
      previousValue: { closureStatus: previousStatus },
      newValue: { closureStatus: "Open" },
      changedBy: ctx.employeeId,
    }),
    writeAuditLog({
      ctx,
      action: "DEAL_REOPENED",
      targetCollection: "deals",
      targetId: deal._id,
    }),
  ]);

  return deal;
}

export async function archiveDeal(
  ctx: AuthContext,
  dealId: string
): Promise<IDealDocument> {
  requireAction(ctx, "Deals", "Delete");
  const deal = await findScopedDeal(ctx, dealId);

  if (deal.isArchived) {
    return deal;
  }

  deal.isArchived = true;
  deal.archivedAt = new Date();
  deal.archivedBy = new Types.ObjectId(ctx.employeeId);
  deal.version += 1;
  await deal.save();

  await Promise.all([
    appendDealHistory({
      workspaceId: ctx.workspaceId,
      dealId: deal._id,
      eventType: "Archived",
      previousValue: { isArchived: false },
      newValue: { isArchived: true },
      changedBy: ctx.employeeId,
    }),
    writeAuditLog({
      ctx,
      action: "DEAL_ARCHIVED",
      targetCollection: "deals",
      targetId: deal._id,
    }),
  ]);

  return deal;
}

export async function restoreDeal(
  ctx: AuthContext,
  dealId: string
): Promise<IDealDocument> {
  requireAction(ctx, "Deals", "Delete");
  const deal = await findScopedDeal(ctx, dealId);

  if (!deal.isArchived) {
    return deal;
  }

  const [company, contact, pipeline, stage] = await Promise.all([
    Company.findOne({ _id: deal.companyId, workspaceId: ctx.workspaceId }).lean(),
    deal.contactId
      ? Contact.findOne({ _id: deal.contactId, workspaceId: ctx.workspaceId }).lean()
      : Promise.resolve(null),
    Pipeline.findOne({ _id: deal.pipelineId, workspaceId: ctx.workspaceId }).lean(),
    PipelineStage.findOne({ _id: deal.dealStageId, workspaceId: ctx.workspaceId }).lean(),
  ]);

  if (!company || company.isArchived) {
    throw new ConflictError("Cannot restore deal while its company is archived");
  }
  if (deal.contactId && (!contact || contact.isArchived)) {
    throw new ConflictError("Cannot restore deal while its contact is archived");
  }
  if (!pipeline || pipeline.isArchived) {
    throw new ConflictError("Cannot restore deal while its pipeline is archived");
  }
  if (!stage || stage.isArchived) {
    throw new ConflictError("Cannot restore deal while its stage is archived");
  }

  deal.isArchived = false;
  deal.archivedAt = null;
  deal.archivedBy = null;
  deal.version += 1;
  await deal.save();

  await Promise.all([
    appendDealHistory({
      workspaceId: ctx.workspaceId,
      dealId: deal._id,
      eventType: "Restored",
      previousValue: { isArchived: true },
      newValue: { isArchived: false },
      changedBy: ctx.employeeId,
    }),
    writeAuditLog({
      ctx,
      action: "DEAL_RESTORED",
      targetCollection: "deals",
      targetId: deal._id,
    }),
  ]);

  return deal;
}
