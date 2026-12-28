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
import {
  getScopedRecordOrThrow,
  requireAction,
} from "@/server/rbac";
import { ModuleKey } from "@/server/types/rbac";
import { NotFoundError, ValidationError } from "@/server/utils/errors";
import { PaginationParams } from "@/server/utils/pagination";
import { CreateInteractionInput } from "@/server/validators/interaction";

async function assertScopedParentEntity(
  ctx: AuthContext,
  entityType: InteractionEntityType,
  entityId: string,
  requireEdit: boolean
): Promise<void> {
  const moduleKey: ModuleKey = entityType === "Lead" ? "Leads" : "Customers";
  requireAction(ctx, moduleKey, "View");
  if (requireEdit) {
    requireAction(ctx, moduleKey, "Edit");
  }

  if (entityType === "Lead") {
    await getScopedRecordOrThrow(
      ctx,
      "Leads",
      Lead,
      entityId,
      { ownerField: "createdBy", assignedField: "assignedEmployeeId" },
      "Lead"
    );
  } else {
    await getScopedRecordOrThrow(
      ctx,
      "Customers",
      Company,
      entityId,
      { ownerField: "createdBy", assignedField: "assignedEmployeeId" },
      "Company"
    );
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
