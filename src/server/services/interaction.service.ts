import { Types } from "mongoose";
import { AuthContext } from "@/server/auth/withAuth";
import {
  Company,
  Contact,
  CustomerInteraction,
  Deal,
  ICustomerInteractionDocument,
  InteractionEntityType,
  Lead,
} from "@/server/models";
import { buildScopeFilter, requireAction } from "@/server/rbac";
import { ModuleKey } from "@/server/types/rbac";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/utils/errors";
import { PaginationParams } from "@/server/utils/pagination";
import { CreateInteractionInput } from "@/server/validators/interaction";

function assertValidObjectId(id: string, label = "ID"): void {
  if (!Types.ObjectId.isValid(id)) {
    throw new ValidationError(`Invalid ${label}`);
  }
}

async function assertScopedParentEntity(
  ctx: AuthContext,
  entityType: InteractionEntityType,
  entityId: string,
  requireEdit: boolean
): Promise<void> {
  assertValidObjectId(entityId, "entityId");

  const moduleKey: ModuleKey = entityType === "Lead" ? "Leads" : "Customers";
  requireAction(ctx, moduleKey, "View");
  if (requireEdit) {
    requireAction(ctx, moduleKey, "Edit");
  }

  const scopeFilter = await buildScopeFilter(ctx, moduleKey, {
    ownerField: "createdBy",
    assignedField: "assignedEmployeeId",
  });

  if (entityType === "Lead") {
    const exists = await Lead.findOne({ _id: entityId, workspaceId: ctx.workspaceId }).lean();
    if (!exists) throw new NotFoundError("Lead not found");
    const scoped = await Lead.findOne({ ...scopeFilter, _id: entityId }).lean();
    if (!scoped) throw new ForbiddenError("You do not have permission to access this lead");
  } else {
    const exists = await Company.findOne({ _id: entityId, workspaceId: ctx.workspaceId }).lean();
    if (!exists) throw new NotFoundError("Company not found");
    const scoped = await Company.findOne({ ...scopeFilter, _id: entityId }).lean();
    if (!scoped) throw new ForbiddenError("You do not have permission to access this company");
  }
}

export async function createInteraction(
  ctx: AuthContext,
  input: CreateInteractionInput
): Promise<ICustomerInteractionDocument> {
  await assertScopedParentEntity(ctx, input.entityType, input.entityId, true);

  if (input.contactId) {
    const contact = await Contact.findOne({
      _id: input.contactId,
      workspaceId: ctx.workspaceId,
      isArchived: false,
    }).lean();
    if (!contact) {
      throw new NotFoundError("Contact not found");
    }
  }

  if (input.dealId) {
    const deal = await Deal.findOne({
      _id: input.dealId,
      workspaceId: ctx.workspaceId,
      isArchived: false,
    }).lean();
    if (!deal) {
      throw new NotFoundError("Deal not found");
    }
  }

  const [interaction] = await CustomerInteraction.create([
    {
      workspaceId: ctx.workspaceId,
      entityType: input.entityType,
      entityId: input.entityId,
      contactId: input.contactId ?? null,
      dealId: input.dealId ?? null,
      channel: input.channel,
      direction: input.direction,
      summary: input.summary,
      occurredAt: input.occurredAt ? new Date(input.occurredAt) : new Date(),
      performedBy: ctx.employeeId,
    },
  ]);

  return interaction;
}

export async function listInteractions(
  ctx: AuthContext,
  pagination: PaginationParams,
  filters: {
    entityType: InteractionEntityType;
    entityId: string;
  }
): Promise<{ items: ICustomerInteractionDocument[]; total: number }> {
  await assertScopedParentEntity(ctx, filters.entityType, filters.entityId, false);

  const query = {
    workspaceId: ctx.workspaceId,
    entityType: filters.entityType,
    entityId: filters.entityId,
  };

  const [items, total] = await Promise.all([
    CustomerInteraction.find(query)
      .sort({ occurredAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit),
    CustomerInteraction.countDocuments(query),
  ]);

  return { items, total };
}
