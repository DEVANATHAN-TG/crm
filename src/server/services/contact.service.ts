import { Types } from "mongoose";
import { AuthContext } from "@/server/auth/withAuth";
import {
  AuthAccount,
  Company,
  Contact,
  Deal,
  Employee,
  IContactDocument,
} from "@/server/models";
import {
  buildScopeFilter,
  getScopedRecordOrThrow,
  requireAction,
} from "@/server/rbac";
import { writeAuditLog } from "@/server/utils/audit";
import { buildDiff } from "@/server/utils/diff";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/server/utils/errors";
import { appendCompanyHistory } from "@/server/utils/history";
import { updateWithVersion } from "@/server/utils/optimisticUpdate";
import { PaginationParams } from "@/server/utils/pagination";
import { withTransaction } from "@/server/utils/transaction";
import { CreateContactInput, UpdateContactInput } from "@/server/validators/customer";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function assertValidObjectId(id: string, label = "ID"): void {
  if (!Types.ObjectId.isValid(id)) {
    throw new ValidationError(`Invalid ${label}`);
  }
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

async function assertUniqueActiveContactEmail(
  workspaceId: string | Types.ObjectId,
  email?: string,
  excludeContactId?: string
): Promise<void> {
  if (!email) return;
  const query: Record<string, unknown> = {
    workspaceId,
    email,
    isArchived: false,
  };
  if (excludeContactId) {
    query._id = { $ne: excludeContactId };
  }
  const existing = await Contact.findOne(query).lean();
  if (existing) {
    throw new ConflictError("An active contact with this email already exists");
  }
}

async function findScopedContact(
  ctx: AuthContext,
  contactId: string
): Promise<IContactDocument> {
  return getScopedRecordOrThrow(
    ctx,
    "Customers",
    Contact,
    contactId,
    { ownerField: "createdBy", assignedField: "assignedEmployeeId" },
    "Contact"
  );
}

export async function listContacts(
  ctx: AuthContext,
  pagination: PaginationParams,
  filters: {
    companyId?: string;
    search?: string;
    isArchived?: boolean;
  }
) {
  requireAction(ctx, "Customers", "View");

  const scopeFilter = await buildScopeFilter(ctx, "Customers", {
    ownerField: "createdBy",
    assignedField: "assignedEmployeeId",
  });

  const matchQuery: Record<string, unknown> = {
    ...scopeFilter,
    isArchived: filters.isArchived ?? false,
  };

  if (filters.companyId) {
    assertValidObjectId(filters.companyId, "companyId");
    matchQuery.companyId = new Types.ObjectId(filters.companyId);
  }

  const pipeline: Record<string, unknown>[] = [
    { $match: matchQuery },
    {
      $lookup: {
        from: "companies",
        localField: "companyId",
        foreignField: "_id",
        as: "companyDoc",
      },
    },
    {
      $unwind: {
        path: "$companyDoc",
        preserveNullAndEmptyArrays: true,
      },
    },
  ];

  if (filters.search) {
    const regex = new RegExp(escapeRegex(filters.search), "i");
    pipeline.push({
      $match: {
        $or: [
          { fullName: regex },
          { email: regex },
          { "companyDoc.companyName": regex },
        ],
      },
    });
  }

  const [result] = await Contact.aggregate<{
    items: Array<Record<string, unknown>>;
    totalArr: Array<{ count: number }>;
  }>([
    ...(pipeline as unknown as Parameters<typeof Contact.aggregate>[0]),
    {
      $facet: {
        items: [
          { $sort: { isPrimary: -1, createdAt: -1 } },
          { $skip: pagination.skip },
          { $limit: pagination.limit },
          {
            $addFields: {
              id: { $toString: "$_id" },
              companyName: { $ifNull: ["$companyDoc.companyName", null] },
              companyIsArchived: { $ifNull: ["$companyDoc.isArchived", false] },
            },
          },
          { $project: { companyDoc: 0 } },
        ],
        totalArr: [{ $count: "count" }],
      },
    },
  ]);

  const items = result?.items ?? [];
  const total = result?.totalArr?.[0]?.count ?? 0;

  return { items, total };
}

export async function createContact(
  ctx: AuthContext,
  input: CreateContactInput
): Promise<IContactDocument> {
  requireAction(ctx, "Customers", "Create");

  const company = await Company.findOne({
    _id: input.companyId,
    workspaceId: ctx.workspaceId,
    isArchived: false,
  }).lean();
  if (!company) {
    throw new NotFoundError("Active company not found in this workspace");
  }

  if (input.assignedEmployeeId) {
    requireAction(ctx, "Customers", "Assign");
    await assertActiveAssignee(ctx.workspaceId, input.assignedEmployeeId);
  }

  await assertUniqueActiveContactEmail(ctx.workspaceId, input.email);

  const existingContactsCount = await Contact.countDocuments({
    workspaceId: ctx.workspaceId,
    companyId: company._id,
    isArchived: false,
  });

  const [contact] = await Contact.create([
    {
      workspaceId: ctx.workspaceId,
      fullName: input.fullName,
      email: input.email,
      phone: input.phone,
      companyId: company._id,
      assignedEmployeeId: input.assignedEmployeeId ?? null,
      isPrimary: existingContactsCount === 0,
      createdBy: ctx.employeeId,
    },
  ]);

  await Promise.all([
    appendCompanyHistory({
      workspaceId: ctx.workspaceId,
      companyId: company._id,
      actionType: "ContactAdded",
      newValue: {
        contactId: contact._id.toString(),
        fullName: contact.fullName,
        email: contact.email,
        isPrimary: contact.isPrimary,
      },
      performedBy: ctx.employeeId,
    }),
    writeAuditLog({
      ctx,
      action: "CONTACT_CREATED",
      targetCollection: "contacts",
      targetId: contact._id,
      newValue: { fullName: contact.fullName, email: contact.email },
    }),
  ]);

  return contact;
}

export async function getContactById(
  ctx: AuthContext,
  contactId: string
): Promise<IContactDocument> {
  requireAction(ctx, "Customers", "View");
  return findScopedContact(ctx, contactId);
}

export async function updateContact(
  ctx: AuthContext,
  contactId: string,
  input: UpdateContactInput
): Promise<IContactDocument> {
  requireAction(ctx, "Customers", "Edit");
  const existing = await findScopedContact(ctx, contactId);

  if (input.companyId && input.companyId !== existing.companyId?.toString()) {
    const targetCompany = await Company.findOne({
      _id: input.companyId,
      workspaceId: ctx.workspaceId,
      isArchived: false,
    }).lean();
    if (!targetCompany) {
      throw new NotFoundError("Target company not found or archived");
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
    requireAction(ctx, "Customers", "Assign");
    if (input.assignedEmployeeId) {
      await assertActiveAssignee(ctx.workspaceId, input.assignedEmployeeId);
    }
  }

  if (input.email !== undefined && input.email !== existing.email) {
    await assertUniqueActiveContactEmail(ctx.workspaceId, input.email, contactId);
  }

  const updateFields: Record<string, unknown> = {};
  if (input.fullName !== undefined) updateFields.fullName = input.fullName;
  if (input.email !== undefined) updateFields.email = input.email;
  if (input.phone !== undefined) updateFields.phone = input.phone;
  if (input.companyId !== undefined) updateFields.companyId = input.companyId;
  if (input.assignedEmployeeId !== undefined) {
    updateFields.assignedEmployeeId = input.assignedEmployeeId ?? null;
  }

  const updated = await updateWithVersion<IContactDocument>(
    Contact,
    { _id: contactId, workspaceId: ctx.workspaceId },
    input.expectedVersion,
    updateFields
  );

  const beforeObj = existing.toObject() as unknown as Record<string, unknown>;
  const afterObj = updated.toObject() as unknown as Record<string, unknown>;
  const { previousValue, newValue } = buildDiff(beforeObj, afterObj, [
    "fullName",
    "email",
    "phone",
    "companyId",
    "assignedEmployeeId",
  ]);

  await writeAuditLog({
    ctx,
    action: "CONTACT_UPDATED",
    targetCollection: "contacts",
    targetId: updated._id,
    previousValue,
    newValue,
  });

  return updated;
}

export async function setPrimaryContact(
  ctx: AuthContext,
  contactId: string
): Promise<IContactDocument> {
  requireAction(ctx, "Customers", "Edit");
  const contact = await findScopedContact(ctx, contactId);

  if (contact.isArchived || !contact.companyId) {
    throw new ConflictError("Only active contacts linked to a company can be set as primary");
  }

  const companyId = contact.companyId;

  return withTransaction(async (session) => {
    await Contact.updateMany(
      {
        workspaceId: ctx.workspaceId,
        companyId,
        _id: { $ne: contact._id },
        isArchived: false,
      },
      {
        $set: { isPrimary: false },
        $inc: { version: 1 },
      },
      { session }
    );

    const updated = await Contact.findOneAndUpdate(
      { _id: contact._id, workspaceId: ctx.workspaceId },
      {
        $set: { isPrimary: true },
        $inc: { version: 1 },
      },
      { new: true, session }
    );

    if (!updated) {
      throw new NotFoundError("Contact not found");
    }

    await writeAuditLog(
      {
        ctx,
        action: "CONTACT_PRIMARY_SET",
        targetCollection: "contacts",
        targetId: updated._id,
        newValue: { companyId: companyId.toString(), isPrimary: true },
      },
      session
    );

    return updated;
  });
}

export async function archiveContact(
  ctx: AuthContext,
  contactId: string
): Promise<IContactDocument> {
  requireAction(ctx, "Customers", "Delete");
  const contact = await findScopedContact(ctx, contactId);

  if (contact.isArchived) {
    return contact;
  }

  const activeDealCount = await Deal.countDocuments({
    workspaceId: ctx.workspaceId,
    contactId: contact._id,
    isArchived: false,
  });
  if (activeDealCount > 0) {
    throw new ConflictError("Cannot archive a contact referenced by an active deal");
  }

  const wasPrimary = contact.isPrimary;

  return withTransaction(async (session) => {
    const archived = await Contact.findOneAndUpdate(
      { _id: contact._id, workspaceId: ctx.workspaceId },
      {
        $set: {
          isArchived: true,
          archivedAt: new Date(),
          archivedBy: ctx.employeeId,
          isPrimary: false,
        },
        $inc: { version: 1 },
      },
      { new: true, session }
    );

    if (!archived) {
      throw new NotFoundError("Contact not found");
    }

    if (wasPrimary && contact.companyId) {
      const replacement = await Contact.findOne({
        workspaceId: ctx.workspaceId,
        companyId: contact.companyId,
        _id: { $ne: contact._id },
        isArchived: false,
      })
        .sort({ createdAt: 1 })
        .session(session);

      if (replacement) {
        replacement.isPrimary = true;
        replacement.version += 1;
        await replacement.save({ session });
      }
    }

    await writeAuditLog(
      {
        ctx,
        action: "CONTACT_ARCHIVED",
        targetCollection: "contacts",
        targetId: archived._id,
      },
      session
    );

    return archived;
  });
}

export async function restoreContact(
  ctx: AuthContext,
  contactId: string
): Promise<IContactDocument> {
  requireAction(ctx, "Customers", "Delete");
  const contact = await findScopedContact(ctx, contactId);

  if (!contact.isArchived) {
    return contact;
  }

  if (contact.companyId) {
    const company = await Company.findOne({
      _id: contact.companyId,
      workspaceId: ctx.workspaceId,
    }).lean();
    if (!company || company.isArchived) {
      throw new ConflictError("Cannot restore contact while its parent company is archived");
    }
  }

  await assertUniqueActiveContactEmail(ctx.workspaceId, contact.email, contactId);

  let shouldBePrimary = false;
  if (contact.companyId) {
    const existingPrimary = await Contact.findOne({
      workspaceId: ctx.workspaceId,
      companyId: contact.companyId,
      isPrimary: true,
      isArchived: false,
    }).lean();
    shouldBePrimary = !existingPrimary;
  }

  contact.isArchived = false;
  contact.archivedAt = null;
  contact.archivedBy = null;
  contact.isPrimary = shouldBePrimary;
  contact.version += 1;
  await contact.save();

  await writeAuditLog({
    ctx,
    action: "CONTACT_RESTORED",
    targetCollection: "contacts",
    targetId: contact._id,
  });

  return contact;
}
