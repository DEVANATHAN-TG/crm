import { Types } from "mongoose";
import { AuthContext } from "@/server/auth/withAuth";
import {
  AuthAccount,
  Company,
  CompanyHistory,
  Contact,
  CustomerInteraction,
  Deal,
  Employee,
  ICompanyDocument,
  Task,
} from "@/server/models";
import { buildScopeFilter, requireAction } from "@/server/rbac";
import { writeAuditLog } from "@/server/utils/audit";
import { buildDiff } from "@/server/utils/diff";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/server/utils/errors";
import { appendCompanyHistory } from "@/server/utils/history";
import { updateWithVersion } from "@/server/utils/optimisticUpdate";
import { PaginationParams } from "@/server/utils/pagination";
import { CreateCompanyInput, UpdateCompanyInput } from "@/server/validators/customer";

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

async function findScopedCompany(
  ctx: AuthContext,
  companyId: string
): Promise<ICompanyDocument> {
  assertValidObjectId(companyId, "companyId");

  const exists = await Company.findOne({
    _id: companyId,
    workspaceId: ctx.workspaceId,
  });
  if (!exists) {
    throw new NotFoundError("Company not found");
  }

  const scopeFilter = await buildScopeFilter(ctx, "Customers", {
    ownerField: "createdBy",
    assignedField: "assignedEmployeeId",
  });
  const scoped = await Company.findOne({ ...scopeFilter, _id: companyId });
  if (!scoped) {
    throw new ForbiddenError("You do not have permission to access this company");
  }

  return scoped;
}

export async function listCompanies(
  ctx: AuthContext,
  pagination: PaginationParams,
  filters: {
    search?: string;
    assignedEmployeeId?: string;
    isArchived?: boolean;
  }
) {
  requireAction(ctx, "Customers", "View");

  const scopeFilter = await buildScopeFilter(ctx, "Customers", {
    ownerField: "createdBy",
    assignedField: "assignedEmployeeId",
  });

  const query: Record<string, unknown> = {
    ...scopeFilter,
    isArchived: filters.isArchived ?? false,
  };

  if (filters.assignedEmployeeId) {
    assertValidObjectId(filters.assignedEmployeeId, "assignedEmployeeId");
    query.assignedEmployeeId = filters.assignedEmployeeId;
  }

  if (filters.search) {
    const regex = new RegExp(escapeRegex(filters.search), "i");
    query.$or = [{ companyName: regex }, { industry: regex }];
  }

  const [companies, total] = await Promise.all([
    Company.find(query)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit),
    Company.countDocuments(query),
  ]);

  const companyIds = companies.map((c) => c._id);
  const workspaceObjId = new Types.ObjectId(ctx.workspaceId);

  const [contactStats, dealStats] = await Promise.all([
    Contact.aggregate<{ _id: Types.ObjectId; count: number }>([
      {
        $match: {
          workspaceId: workspaceObjId,
          companyId: { $in: companyIds },
          isArchived: false,
        },
      },
      { $group: { _id: "$companyId", count: { $sum: 1 } } },
    ]),
    Deal.aggregate<{ _id: Types.ObjectId; count: number }>([
      {
        $match: {
          workspaceId: workspaceObjId,
          companyId: { $in: companyIds },
          isArchived: false,
        },
      },
      { $group: { _id: "$companyId", count: { $sum: 1 } } },
    ]),
  ]);

  const contactCountMap = new Map(contactStats.map((s) => [s._id.toString(), s.count]));
  const dealCountMap = new Map(dealStats.map((s) => [s._id.toString(), s.count]));

  const items = companies.map((c) => {
    const id = c._id.toString();
    return {
      ...c.toJSON(),
      contactCount: contactCountMap.get(id) ?? 0,
      activeDealCount: dealCountMap.get(id) ?? 0,
    };
  });

  return { items, total };
}

export async function createCompany(
  ctx: AuthContext,
  input: CreateCompanyInput
): Promise<ICompanyDocument> {
  requireAction(ctx, "Customers", "Create");

  if (input.assignedEmployeeId) {
    requireAction(ctx, "Customers", "Assign");
    await assertActiveAssignee(ctx.workspaceId, input.assignedEmployeeId);
  }

  const [company] = await Company.create([
    {
      workspaceId: ctx.workspaceId,
      companyName: input.companyName,
      industry: input.industry,
      website: input.website,
      createdBy: ctx.employeeId,
      assignedEmployeeId: input.assignedEmployeeId ?? null,
    },
  ]);

  await Promise.all([
    appendCompanyHistory({
      workspaceId: ctx.workspaceId,
      companyId: company._id,
      actionType: "Created",
      newValue: {
        companyName: company.companyName,
        industry: company.industry,
        website: company.website,
      },
      performedBy: ctx.employeeId,
    }),
    writeAuditLog({
      ctx,
      action: "COMPANY_CREATED",
      targetCollection: "companies",
      targetId: company._id,
      newValue: { companyName: company.companyName },
    }),
  ]);

  return company;
}

export async function getCompanyById(ctx: AuthContext, companyId: string) {
  requireAction(ctx, "Customers", "View");
  const company = await findScopedCompany(ctx, companyId);

  const ownerId = company.assignedEmployeeId ?? company.createdBy;
  const owner = await Employee.findOne({
    _id: ownerId,
    workspaceId: ctx.workspaceId,
  })
    .select("fullName email")
    .lean();

  return {
    company,
    owner: owner
      ? {
          id: owner._id.toString(),
          fullName: owner.fullName,
          email: owner.email,
        }
      : null,
  };
}

export async function updateCompany(
  ctx: AuthContext,
  companyId: string,
  input: UpdateCompanyInput
): Promise<ICompanyDocument> {
  requireAction(ctx, "Customers", "Edit");
  const existing = await findScopedCompany(ctx, companyId);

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

  const updateFields: Record<string, unknown> = {};
  if (input.companyName !== undefined) updateFields.companyName = input.companyName;
  if (input.industry !== undefined) updateFields.industry = input.industry ?? undefined;
  if (input.website !== undefined) updateFields.website = input.website ?? undefined;
  if (input.assignedEmployeeId !== undefined) {
    updateFields.assignedEmployeeId = input.assignedEmployeeId ?? null;
  }

  const updated = await updateWithVersion<ICompanyDocument>(
    Company,
    { _id: companyId, workspaceId: ctx.workspaceId },
    input.expectedVersion,
    updateFields
  );

  const beforeObj = existing.toObject() as unknown as Record<string, unknown>;
  const afterObj = updated.toObject() as unknown as Record<string, unknown>;
  const { previousValue, newValue } = buildDiff(beforeObj, afterObj, [
    "companyName",
    "industry",
    "website",
    "assignedEmployeeId",
  ]);

  await Promise.all([
    appendCompanyHistory({
      workspaceId: ctx.workspaceId,
      companyId: updated._id,
      actionType: "Updated",
      previousValue,
      newValue,
      performedBy: ctx.employeeId,
    }),
    writeAuditLog({
      ctx,
      action: "COMPANY_UPDATED",
      targetCollection: "companies",
      targetId: updated._id,
      previousValue,
      newValue,
    }),
  ]);

  return updated;
}

export async function archiveCompany(
  ctx: AuthContext,
  companyId: string
): Promise<ICompanyDocument> {
  requireAction(ctx, "Customers", "Delete");
  const company = await findScopedCompany(ctx, companyId);

  if (company.isArchived) {
    return company;
  }

  const [activeContactsCount, activeDealsCount] = await Promise.all([
    Contact.countDocuments({
      workspaceId: ctx.workspaceId,
      companyId: company._id,
      isArchived: false,
    }),
    Deal.countDocuments({
      workspaceId: ctx.workspaceId,
      companyId: company._id,
      isArchived: false,
    }),
  ]);

  if (activeContactsCount > 0 || activeDealsCount > 0) {
    throw new ConflictError(
      "Cannot archive company with active contacts or active deals"
    );
  }

  company.isArchived = true;
  company.archivedAt = new Date();
  company.archivedBy = new Types.ObjectId(ctx.employeeId);
  company.version += 1;
  await company.save();

  await Promise.all([
    appendCompanyHistory({
      workspaceId: ctx.workspaceId,
      companyId: company._id,
      actionType: "Archived",
      previousValue: { isArchived: false },
      newValue: { isArchived: true },
      performedBy: ctx.employeeId,
    }),
    writeAuditLog({
      ctx,
      action: "COMPANY_ARCHIVED",
      targetCollection: "companies",
      targetId: company._id,
    }),
  ]);

  return company;
}

export async function restoreCompany(
  ctx: AuthContext,
  companyId: string
): Promise<ICompanyDocument> {
  requireAction(ctx, "Customers", "Delete");
  const company = await findScopedCompany(ctx, companyId);

  if (!company.isArchived) {
    return company;
  }

  company.isArchived = false;
  company.archivedAt = null;
  company.archivedBy = null;
  company.version += 1;
  await company.save();

  await Promise.all([
    appendCompanyHistory({
      workspaceId: ctx.workspaceId,
      companyId: company._id,
      actionType: "Restored",
      previousValue: { isArchived: true },
      newValue: { isArchived: false },
      performedBy: ctx.employeeId,
    }),
    writeAuditLog({
      ctx,
      action: "COMPANY_RESTORED",
      targetCollection: "companies",
      targetId: company._id,
    }),
  ]);

  return company;
}

export type Company360Tab = "contacts" | "deals" | "tasks" | "activity";

export async function getCompany360(
  ctx: AuthContext,
  companyId: string,
  tab: Company360Tab
) {
  requireAction(ctx, "Customers", "View");
  const company = await findScopedCompany(ctx, companyId);

  if (tab === "contacts") {
    const contacts = await Contact.find({
      workspaceId: ctx.workspaceId,
      companyId: company._id,
      isArchived: false,
    }).sort({ isPrimary: -1, createdAt: -1 });
    return { tab, items: contacts };
  }

  if (tab === "deals") {
    requireAction(ctx, "Deals", "View");
    const dealScope = await buildScopeFilter(ctx, "Deals", {
      ownerField: "createdBy",
      assignedField: "assignedEmployeeId",
    });
    const deals = await Deal.find({
      ...dealScope,
      companyId: company._id,
      isArchived: false,
    }).sort({ createdAt: -1 });
    return { tab, items: deals };
  }

  if (tab === "tasks") {
    requireAction(ctx, "Tasks", "View");
    const taskScope = await buildScopeFilter(ctx, "Tasks", {
      ownerField: "createdBy",
      assignedField: "assignedEmployeeId",
    });
    const tasks = await Task.find({
      ...taskScope,
      relatedEntityType: "Company",
      relatedEntityId: company._id,
      isArchived: false,
    }).sort({ dueAt: 1, createdAt: -1 });
    return { tab, items: tasks };
  }

  const [histories, interactions] = await Promise.all([
    CompanyHistory.find({
      workspaceId: ctx.workspaceId,
      companyId: company._id,
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    CustomerInteraction.find({
      workspaceId: ctx.workspaceId,
      entityType: "Company",
      entityId: company._id,
    })
      .sort({ occurredAt: -1 })
      .limit(50)
      .lean(),
  ]);

  const timeline = [
    ...histories.map((h) => ({
      kind: "history" as const,
      timestamp: h.createdAt,
      item: h,
    })),
    ...interactions.map((i) => ({
      kind: "interaction" as const,
      timestamp: i.occurredAt,
      item: i,
    })),
  ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  return { tab, items: timeline };
}
