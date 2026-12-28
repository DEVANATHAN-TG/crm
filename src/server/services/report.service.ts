import { Types } from "mongoose";
import { AuthContext } from "@/server/auth/withAuth";
import {
  Company,
  Contact,
  CustomerInteraction,
  Deal,
  Employee,
  Lead,
  LeadStatus,
  PipelineStage,
  Task,
  Workspace,
} from "@/server/models";
import {
  buildScopeFilter,
  getDirectReportIds,
  getScope,
  getSubordinateIds,
  hasAction,
  requireAction,
  ScopeFields,
} from "@/server/rbac";
import { ModuleKey } from "@/server/types/rbac";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/utils/errors";
import { parseDateRange } from "@/server/utils/dateRange";
import { PaginationParams } from "@/server/utils/pagination";

export type ReportType =
  | "leads"
  | "customers"
  | "sales"
  | "employee-performance"
  | "lead-conversion"
  | "follow-ups";

export const VALID_REPORT_TYPES: readonly ReportType[] = [
  "leads",
  "customers",
  "sales",
  "employee-performance",
  "lead-conversion",
  "follow-ups",
] as const;

export interface ReportFilters {
  dateFrom?: string;
  dateTo?: string;
  employeeId?: string;
  leadSource?: string;
  leadStatus?: LeadStatus;
  dealStageId?: string;
  service?: string;
}

const MAX_EXPORT_ROWS = 50_000;

function decimalToNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  return Number(value.toString());
}

function assertValidObjectId(id: string, label = "ID"): void {
  if (!Types.ObjectId.isValid(id)) {
    throw new ValidationError(`Invalid ${label}`);
  }
}

async function resolveDateRange(ctx: AuthContext, filters: ReportFilters) {
  const workspace = await Workspace.findById(ctx.workspaceId).select("timeZone currencyCode").lean();
  if (!workspace) {
    throw new NotFoundError("Workspace not found");
  }

  const timeZone = workspace.timeZone || "UTC";
  const now = new Date();
  const { from, toExclusive, fromLabel, toLabel } = parseDateRange(
    { dateFrom: filters.dateFrom, dateTo: filters.dateTo },
    timeZone,
    now
  );

  return {
    from,
    toExclusive,
    fromLabel,
    toLabel,
    timeZone,
    currencyCode: workspace.currencyCode,
    now,
  };
}

async function assertEmployeeInModuleScope(
  ctx: AuthContext,
  moduleKey: ModuleKey,
  employeeId?: string
): Promise<Types.ObjectId | undefined> {
  if (!employeeId) return undefined;
  assertValidObjectId(employeeId, "employeeId");

  const scope = getScope(ctx.permissions, moduleKey);
  if (scope === "AllWorkspaceRecords") {
    return new Types.ObjectId(employeeId);
  }

  let allowedIds: string[] = [ctx.employeeId];
  if (scope === "DirectReports") {
    const direct = await getDirectReportIds(ctx.workspaceId, ctx.employeeId);
    allowedIds = [ctx.employeeId, ...direct];
  } else if (scope === "SubordinateHierarchy") {
    const subs = await getSubordinateIds(ctx.workspaceId, ctx.employeeId);
    allowedIds = [ctx.employeeId, ...subs];
  }

  if (!allowedIds.includes(employeeId)) {
    throw new ForbiddenError("Requested employeeId is outside your allowed scope");
  }

  return new Types.ObjectId(employeeId);
}

function buildEmployeeNarrowing(
  employeeObjId: Types.ObjectId | undefined,
  fields: ScopeFields
): Record<string, unknown> {
  if (!employeeObjId) return {};
  if (fields.ownerField && fields.assignedField && fields.ownerField !== fields.assignedField) {
    return {
      $or: [
        { [fields.ownerField]: employeeObjId },
        { [fields.assignedField]: employeeObjId },
      ],
    };
  }
  const f = fields.ownerField ?? fields.assignedField ?? "_id";
  return { [f]: employeeObjId };
}

export interface EmployeePerformanceQueryInput {
  workspaceId: string;
  employeeIds: Types.ObjectId[];
  from: Date;
  toExclusive: Date;
  now: Date;
  includeLeads?: boolean;
  includeDeals?: boolean;
  includeTasks?: boolean;
  includeInteractions?: boolean;
}

export async function computeEmployeePerformanceMetrics({
  workspaceId,
  employeeIds,
  from,
  toExclusive,
  now,
  includeLeads = true,
  includeDeals = true,
  includeTasks = true,
  includeInteractions = true,
}: EmployeePerformanceQueryInput) {
  const workspaceObjId = new Types.ObjectId(workspaceId);
  const dateMatch = { createdAt: { $gte: from, $lt: toExclusive } };

  const [leadCounts, dealAggs, taskAggs, interactionCounts] = await Promise.all([
    includeLeads && employeeIds.length > 0
      ? Lead.aggregate<{ _id: Types.ObjectId; count: number }>([
          {
            $match: {
              workspaceId: workspaceObjId,
              assignedEmployeeId: { $in: employeeIds },
              isArchived: false,
              ...dateMatch,
            },
          },
          { $group: { _id: "$assignedEmployeeId", count: { $sum: 1 } } },
        ])
      : Promise.resolve([]),
    includeDeals && employeeIds.length > 0
      ? Deal.aggregate<{
          _id: { empId: Types.ObjectId; status: string };
          count: number;
          totalValue: Types.Decimal128;
        }>([
          {
            $match: {
              workspaceId: workspaceObjId,
              assignedEmployeeId: { $in: employeeIds },
              isArchived: false,
              ...dateMatch,
            },
          },
          {
            $group: {
              _id: { empId: "$assignedEmployeeId", status: "$closureStatus" },
              count: { $sum: 1 },
              totalValue: { $sum: "$dealValue" },
            },
          },
        ])
      : Promise.resolve([]),
    includeTasks && employeeIds.length > 0
      ? Task.aggregate<{
          _id: Types.ObjectId;
          completed: number;
          open: number;
          overdue: number;
        }>([
          {
            $match: {
              workspaceId: workspaceObjId,
              assignedEmployeeId: { $in: employeeIds },
              isArchived: false,
              ...dateMatch,
            },
          },
          {
            $group: {
              _id: "$assignedEmployeeId",
              completed: {
                $sum: { $cond: [{ $eq: ["$status", "Completed"] }, 1, 0] },
              },
              open: {
                $sum: {
                  $cond: [{ $in: ["$status", ["Pending", "InProgress"]] }, 1, 0],
                },
              },
              overdue: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $in: ["$status", ["Pending", "InProgress"]] },
                        { $lt: ["$dueAt", now] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ])
      : Promise.resolve([]),
    includeInteractions && employeeIds.length > 0
      ? CustomerInteraction.aggregate<{ _id: Types.ObjectId; count: number }>([
          {
            $match: {
              workspaceId: workspaceObjId,
              performedBy: { $in: employeeIds },
              occurredAt: { $gte: from, $lt: toExclusive },
            },
          },
          { $group: { _id: "$performedBy", count: { $sum: 1 } } },
        ])
      : Promise.resolve([]),
  ]);

  const leadMap = new Map(leadCounts.map((l) => [l._id.toString(), l.count]));
  const taskMap = new Map(taskAggs.map((t) => [t._id.toString(), t]));
  const interactionMap = new Map(
    interactionCounts.map((i) => [i._id.toString(), i.count])
  );

  const dealByEmp = new Map<
    string,
    {
      openDealsCount: number;
      openPipelineValue: number;
      wonDealsCount: number;
      wonRevenue: number;
      lostDealsCount: number;
    }
  >();

  for (const d of dealAggs) {
    const empId = d._id.empId.toString();
    const entry = dealByEmp.get(empId) ?? {
      openDealsCount: 0,
      openPipelineValue: 0,
      wonDealsCount: 0,
      wonRevenue: 0,
      lostDealsCount: 0,
    };
    const val = decimalToNumber(d.totalValue);
    if (d._id.status === "Open") {
      entry.openDealsCount = d.count;
      entry.openPipelineValue = val;
    } else if (d._id.status === "Won") {
      entry.wonDealsCount = d.count;
      entry.wonRevenue = val;
    } else if (d._id.status === "Lost") {
      entry.lostDealsCount = d.count;
    }
    dealByEmp.set(empId, entry);
  }

  return { leadMap, taskMap, interactionMap, dealByEmp };
}

export async function generateReport(
  ctx: AuthContext,
  type: ReportType,
  filters: ReportFilters,
  pagination: PaginationParams
) {
  requireAction(ctx, "Reports", "View");
  const { from, toExclusive, fromLabel, toLabel, timeZone, currencyCode, now } =
    await resolveDateRange(ctx, filters);
  const dateMatch = { createdAt: { $gte: from, $lt: toExclusive } };
  const reportMeta = {
    dateFrom: fromLabel,
    dateTo: toLabel,
    fromUtc: from.toISOString(),
    toExclusiveUtc: toExclusive.toISOString(),
    currencyCode,
  };

  if (type === "leads") {
    requireAction(ctx, "Leads", "View");
    const targetEmp = await assertEmployeeInModuleScope(ctx, "Leads", filters.employeeId);
    const scopeFilter = await buildScopeFilter(ctx, "Leads", {
      ownerField: "createdBy",
      assignedField: "assignedEmployeeId",
    });

    const match: Record<string, unknown> = {
      ...scopeFilter,
      ...dateMatch,
      isArchived: false,
      ...buildEmployeeNarrowing(targetEmp, {
        ownerField: "createdBy",
        assignedField: "assignedEmployeeId",
      }),
    };
    if (filters.leadSource) match.leadSource = filters.leadSource;
    if (filters.leadStatus) match.leadStatus = filters.leadStatus;
    if (filters.service) match.serviceInterested = filters.service;

    const [rows, total, statusGroups, sourceGroups] = await Promise.all([
      Lead.find(match).sort({ createdAt: -1 }).skip(pagination.skip).limit(pagination.limit).lean(),
      Lead.countDocuments(match),
      Lead.aggregate<{ _id: string; count: number }>([
        { $match: match },
        { $group: { _id: "$leadStatus", count: { $sum: 1 } } },
      ]),
      Lead.aggregate<{ _id: string; count: number }>([
        { $match: match },
        { $group: { _id: { $ifNull: ["$leadSource", "Unknown"] }, count: { $sum: 1 } } },
      ]),
    ]);

    const statusCounts = new Map(statusGroups.map((s) => [s._id, s.count]));
    const funnel = [
      { stage: "New", count: statusCounts.get("New") ?? 0 },
      { stage: "Contacted", count: statusCounts.get("Contacted") ?? 0 },
      {
        stage: "Qualified",
        count:
          (statusCounts.get("Qualified") ?? 0) +
          (statusCounts.get("Proposal Sent") ?? 0) +
          (statusCounts.get("Negotiation") ?? 0),
      },
      { stage: "Converted", count: statusCounts.get("Won") ?? 0 },
      { stage: "Lost", count: statusCounts.get("Lost") ?? 0 },
    ].map((pt) => ({
      ...pt,
      pctOfTotal: total > 0 ? Math.round((pt.count / total) * 10000) / 100 : 0,
    }));

    return {
      type,
      meta: reportMeta,
      summary: {
        totalLeads: total,
        funnel,
        sourceBreakdown: sourceGroups.map((g) => ({ source: g._id, count: g.count })),
      },
      rows,
      total,
    };
  }

  if (type === "customers") {
    requireAction(ctx, "Customers", "View");
    const targetEmp = await assertEmployeeInModuleScope(ctx, "Customers", filters.employeeId);
    const scopeFilter = await buildScopeFilter(ctx, "Customers", {
      ownerField: "createdBy",
      assignedField: "assignedEmployeeId",
    });

    const match: Record<string, unknown> = {
      ...scopeFilter,
      ...dateMatch,
      isArchived: false,
      ...buildEmployeeNarrowing(targetEmp, {
        ownerField: "createdBy",
        assignedField: "assignedEmployeeId",
      }),
    };

    const [companies, total] = await Promise.all([
      Company.find(match).sort({ createdAt: -1 }).skip(pagination.skip).limit(pagination.limit).lean(),
      Company.countDocuments(match),
    ]);

    const companyIds = companies.map((c) => c._id);
    const workspaceObjId = new Types.ObjectId(ctx.workspaceId);

    const [contactCounts, dealCounts, totalContacts] = await Promise.all([
      Contact.aggregate<{ _id: Types.ObjectId; count: number }>([
        { $match: { workspaceId: workspaceObjId, companyId: { $in: companyIds }, isArchived: false } },
        { $group: { _id: "$companyId", count: { $sum: 1 } } },
      ]),
      Deal.aggregate<{ _id: Types.ObjectId; count: number }>([
        { $match: { workspaceId: workspaceObjId, companyId: { $in: companyIds }, isArchived: false } },
        { $group: { _id: "$companyId", count: { $sum: 1 } } },
      ]),
      Contact.countDocuments({ workspaceId: workspaceObjId, isArchived: false, ...dateMatch }),
    ]);

    const contactMap = new Map(contactCounts.map((c) => [c._id.toString(), c.count]));
    const dealMap = new Map(dealCounts.map((d) => [d._id.toString(), d.count]));

    const rows = companies.map((c) => ({
      ...c,
      id: c._id.toString(),
      contactCount: contactMap.get(c._id.toString()) ?? 0,
      activeDealCount: dealMap.get(c._id.toString()) ?? 0,
    }));

    return {
      type,
      meta: reportMeta,
      summary: {
        totalCompanies: total,
        totalContacts,
      },
      rows,
      total,
    };
  }

  if (type === "sales") {
    requireAction(ctx, "Deals", "View");
    const targetEmp = await assertEmployeeInModuleScope(ctx, "Deals", filters.employeeId);
    const scopeFilter = await buildScopeFilter(ctx, "Deals", {
      ownerField: "createdBy",
      assignedField: "assignedEmployeeId",
    });

    const match: Record<string, unknown> = {
      ...scopeFilter,
      ...dateMatch,
      isArchived: false,
      ...buildEmployeeNarrowing(targetEmp, {
        ownerField: "createdBy",
        assignedField: "assignedEmployeeId",
      }),
    };
    if (filters.dealStageId) {
      assertValidObjectId(filters.dealStageId, "dealStageId");
      match.dealStageId = new Types.ObjectId(filters.dealStageId);
    }
    if (filters.service) match.serviceProduct = filters.service;

    const [deals, total, stageGroups, lostGroups, monthlyTrend, allStages] = await Promise.all([
      Deal.find(match).sort({ createdAt: -1 }).skip(pagination.skip).limit(pagination.limit),
      Deal.countDocuments(match),
      Deal.aggregate<{
        _id: { stageId: Types.ObjectId; status: string };
        count: number;
        totalValue: Types.Decimal128;
      }>([
        { $match: match },
        {
          $group: {
            _id: { stageId: "$dealStageId", status: "$closureStatus" },
            count: { $sum: 1 },
            totalValue: { $sum: "$dealValue" },
          },
        },
      ]),
      Deal.aggregate<{ _id: string; count: number; lostValue: Types.Decimal128 }>([
        { $match: { ...match, closureStatus: "Lost" } },
        {
          $group: {
            _id: { $ifNull: ["$lostReason", "Unspecified"] },
            count: { $sum: 1 },
            lostValue: { $sum: "$dealValue" },
          },
        },
        { $sort: { count: -1 } },
      ]),
      Deal.aggregate<{
        _id: { month: string; status: string };
        totalValue: Types.Decimal128;
      }>([
        { $match: match },
        {
          $group: {
            _id: {
              month: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: timeZone } },
              status: "$closureStatus",
            },
            totalValue: { $sum: "$dealValue" },
          },
        },
        { $sort: { "_id.month": 1 } },
      ]),
      PipelineStage.find({ workspaceId: ctx.workspaceId, isArchived: false }).lean(),
    ]);

    const stageMap = new Map(allStages.map((s) => [s._id.toString(), s]));
    let openPipelineValue = 0;
    let wonRevenue = 0;
    let weightedForecast = 0;
    let wonCount = 0;
    let lostCount = 0;

    const stageAggMap = new Map<
      string,
      { stageName: string; dealCount: number; totalValue: number; weightedValue: number }
    >();

    for (const g of stageGroups) {
      const stageId = g._id.stageId.toString();
      const stageInfo = stageMap.get(stageId);
      const val = decimalToNumber(g.totalValue);
      const prob = stageInfo?.probability ?? 0;
      const weighted = Math.round(val * (prob / 100) * 100) / 100;

      if (g._id.status === "Open") {
        openPipelineValue += val;
        weightedForecast += weighted;
      } else if (g._id.status === "Won") {
        wonRevenue += val;
        wonCount += g.count;
      } else if (g._id.status === "Lost") {
        lostCount += g.count;
      }

      const existing = stageAggMap.get(stageId) ?? {
        stageName: stageInfo?.stageName ?? "Unknown",
        dealCount: 0,
        totalValue: 0,
        weightedValue: 0,
      };
      existing.dealCount += g.count;
      existing.totalValue += val;
      existing.weightedValue += weighted;
      stageAggMap.set(stageId, existing);
    }

    const closedTotal = wonCount + lostCount;
    const winRatePct =
      closedTotal > 0 ? Math.round((wonCount / closedTotal) * 10000) / 100 : 0;

    const trendMap = new Map<string, { monthKey: string; openValue: number; wonValue: number }>();
    for (const m of monthlyTrend) {
      const entry = trendMap.get(m._id.month) ?? {
        monthKey: m._id.month,
        openValue: 0,
        wonValue: 0,
      };
      if (m._id.status === "Open") entry.openValue = decimalToNumber(m.totalValue);
      if (m._id.status === "Won") entry.wonValue = decimalToNumber(m.totalValue);
      trendMap.set(m._id.month, entry);
    }

    return {
      type,
      meta: reportMeta,
      summary: {
        totalDeals: total,
        openPipelineValue,
        wonRevenue,
        weightedForecast: Math.round(weightedForecast * 100) / 100,
        winRatePct,
        stageBreakdown: Array.from(stageAggMap.values()),
        lostReasons: lostGroups.map((l) => ({
          reason: l._id,
          count: l.count,
          lostValue: decimalToNumber(l.lostValue),
        })),
        revenueTrend: Array.from(trendMap.values()),
      },
      rows: deals.map((d) => d.toJSON()),
      total,
    };
  }

  if (type === "lead-conversion") {
    requireAction(ctx, "Leads", "View");
    const targetEmp = await assertEmployeeInModuleScope(ctx, "Leads", filters.employeeId);
    const scopeFilter = await buildScopeFilter(ctx, "Leads", {
      ownerField: "createdBy",
      assignedField: "assignedEmployeeId",
    });

    const match: Record<string, unknown> = {
      ...scopeFilter,
      ...dateMatch,
      isArchived: false,
      ...buildEmployeeNarrowing(targetEmp, {
        ownerField: "createdBy",
        assignedField: "assignedEmployeeId",
      }),
    };
    if (filters.leadSource) match.leadSource = filters.leadSource;

    const sourceAgg = await Lead.aggregate<{
      _id: string;
      totalLeads: number;
      qualifiedCount: number;
      convertedCount: number;
    }>([
      { $match: match },
      {
        $group: {
          _id: { $ifNull: ["$leadSource", "Unknown"] },
          totalLeads: { $sum: 1 },
          qualifiedCount: {
            $sum: {
              $cond: [
                { $in: ["$leadStatus", ["Qualified", "Proposal Sent", "Negotiation", "Won"]] },
                1,
                0,
              ],
            },
          },
          convertedCount: {
            $sum: { $cond: [{ $eq: ["$leadStatus", "Won"] }, 1, 0] },
          },
        },
      },
      { $sort: { totalLeads: -1 } },
    ]);

    let wonRevenueBySource = new Map<string, number>();
    if (hasAction(ctx.permissions, "Deals", "View")) {
      const convertedLeads = await Lead.find({
        ...match,
        convertedDealId: { $ne: null },
      })
        .select("leadSource convertedDealId")
        .lean();
      const dealIds = convertedLeads
        .map((l) => l.convertedDealId)
        .filter((id): id is Types.ObjectId => Boolean(id));
      if (dealIds.length > 0) {
        const wonDeals = await Deal.find({
          _id: { $in: dealIds },
          workspaceId: ctx.workspaceId,
          closureStatus: "Won",
          isArchived: false,
        })
          .select("dealValue")
          .lean();
        const dealValMap = new Map(
          wonDeals.map((d) => [d._id.toString(), decimalToNumber(d.dealValue)])
        );
        const revMap = new Map<string, number>();
        for (const l of convertedLeads) {
          const src = l.leadSource ?? "Unknown";
          const val = l.convertedDealId ? dealValMap.get(l.convertedDealId.toString()) ?? 0 : 0;
          revMap.set(src, (revMap.get(src) ?? 0) + val);
        }
        wonRevenueBySource = revMap;
      }
    }

    const allRows = sourceAgg.map((s) => ({
      source: s._id,
      totalLeads: s.totalLeads,
      qualifiedCount: s.qualifiedCount,
      convertedCount: s.convertedCount,
      conversionPct:
        s.totalLeads > 0 ? Math.round((s.convertedCount / s.totalLeads) * 10000) / 100 : 0,
      wonRevenue: wonRevenueBySource.get(s._id) ?? 0,
    }));

    const totalLeads = allRows.reduce((sum, r) => sum + r.totalLeads, 0);
    const convertedCount = allRows.reduce((sum, r) => sum + r.convertedCount, 0);
    const pagedRows = allRows.slice(pagination.skip, pagination.skip + pagination.limit);

    return {
      type,
      meta: reportMeta,
      summary: {
        totalLeads,
        convertedCount,
        conversionPct:
          totalLeads > 0 ? Math.round((convertedCount / totalLeads) * 10000) / 100 : 0,
      },
      rows: pagedRows,
      total: allRows.length,
    };
  }

  if (type === "follow-ups") {
    requireAction(ctx, "Tasks", "View");
    const targetEmp = await assertEmployeeInModuleScope(ctx, "Tasks", filters.employeeId);
    const scopeFilter = await buildScopeFilter(ctx, "Tasks", {
      ownerField: "createdBy",
      assignedField: "assignedEmployeeId",
    });

    const match: Record<string, unknown> = {
      ...scopeFilter,
      ...dateMatch,
      isArchived: false,
      ...buildEmployeeNarrowing(targetEmp, {
        ownerField: "createdBy",
        assignedField: "assignedEmployeeId",
      }),
    };

    const [rows, total, statusGroups, overdueCount] = await Promise.all([
      Task.find(match).sort({ dueAt: 1 }).skip(pagination.skip).limit(pagination.limit).lean(),
      Task.countDocuments(match),
      Task.aggregate<{ _id: string; count: number }>([
        { $match: match },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Task.countDocuments({
        ...match,
        status: { $in: ["Pending", "InProgress"] },
        dueAt: { $lt: now },
      }),
    ]);

    const statusMap = new Map(statusGroups.map((s) => [s._id, s.count]));
    const taskHealth = [
      { status: "Overdue", count: overdueCount },
      { status: "Pending", count: statusMap.get("Pending") ?? 0 },
      { status: "In Progress", count: statusMap.get("InProgress") ?? 0 },
      { status: "Completed", count: statusMap.get("Completed") ?? 0 },
      { status: "Cancelled", count: statusMap.get("Cancelled") ?? 0 },
    ];

    return {
      type,
      meta: reportMeta,
      summary: {
        totalTasks: total,
        overdueCount,
        completedCount: statusMap.get("Completed") ?? 0,
        taskHealth,
      },
      rows,
      total,
    };
  }

  // employee-performance
  requireAction(ctx, "Employees", "View");
  const targetEmp = await assertEmployeeInModuleScope(ctx, "Employees", filters.employeeId);
  const empScopeFilter = await buildScopeFilter(ctx, "Employees", {
    ownerField: "_id",
    assignedField: "_id",
  });

  const empMatch: Record<string, unknown> = {
    isArchived: false,
    $and: [empScopeFilter, ...(targetEmp ? [{ _id: targetEmp }] : [])],
  };

  const [employees, totalEmployees] = await Promise.all([
    Employee.find(empMatch)
      .select("fullName designation department")
      .sort({ fullName: 1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    Employee.countDocuments(empMatch),
  ]);

  const empIds = employees.map((e) => e._id);
  const { leadMap, taskMap, interactionMap, dealByEmp } =
    await computeEmployeePerformanceMetrics({
      workspaceId: ctx.workspaceId,
      employeeIds: empIds,
      from,
      toExclusive,
      now,
      includeLeads: hasAction(ctx.permissions, "Leads", "View"),
      includeDeals: hasAction(ctx.permissions, "Deals", "View"),
      includeTasks: hasAction(ctx.permissions, "Tasks", "View"),
    });

  const rows = employees.map((emp) => {
    const id = emp._id.toString();
    const deals = dealByEmp.get(id) ?? {
      openDealsCount: 0,
      openPipelineValue: 0,
      wonDealsCount: 0,
      wonRevenue: 0,
      lostDealsCount: 0,
    };
    const closed = deals.wonDealsCount + deals.lostDealsCount;
    const tasks = taskMap.get(id) ?? { completed: 0, overdue: 0 };

    return {
      employeeId: id,
      fullName: emp.fullName,
      designation: emp.designation ?? "",
      department: emp.department ?? "",
      leadsHandled: leadMap.get(id) ?? 0,
      openDealsCount: deals.openDealsCount,
      openPipelineValue: deals.openPipelineValue,
      wonDealsCount: deals.wonDealsCount,
      wonRevenue: deals.wonRevenue,
      lostDealsCount: deals.lostDealsCount,
      winRatePct: closed > 0 ? Math.round((deals.wonDealsCount / closed) * 10000) / 100 : 0,
      tasksCompleted: tasks.completed,
      tasksOverdue: tasks.overdue,
      interactionsLogged: interactionMap.get(id) ?? 0,
    };
  });

  return {
    type,
    meta: reportMeta,
    summary: {
      totalEmployees,
      totalWonRevenue: rows.reduce((s, r) => s + r.wonRevenue, 0),
      totalOpenPipelineValue: rows.reduce((s, r) => s + r.openPipelineValue, 0),
    },
    rows,
    total: totalEmployees,
  };
}

export interface ExportTableData {
  columns: { header: string; key: string }[];
  rows: Record<string, unknown>[];
}

export async function getReportExportData(
  ctx: AuthContext,
  type: ReportType,
  filters: ReportFilters
): Promise<ExportTableData> {
  requireAction(ctx, "Reports", "View");
  requireAction(ctx, "Reports", "Export");

  const result = await generateReport(ctx, type, filters, {
    page: 1,
    limit: MAX_EXPORT_ROWS + 1,
    skip: 0,
  });

  if (result.total > MAX_EXPORT_ROWS || result.rows.length > MAX_EXPORT_ROWS) {
    throw new ValidationError(
      `Export exceeds maximum of ${MAX_EXPORT_ROWS} rows. Please narrow your filters.`
    );
  }

  const rawRows = result.rows as Record<string, unknown>[];

  if (type === "leads") {
    return {
      columns: [
        { header: "Full Name", key: "fullName" },
        { header: "Email", key: "emailAddress" },
        { header: "Phone", key: "phoneNumber" },
        { header: "Company", key: "companyName" },
        { header: "Service", key: "serviceInterested" },
        { header: "Source", key: "leadSource" },
        { header: "Status", key: "leadStatus" },
        { header: "Created At", key: "createdAt" },
      ],
      rows: rawRows,
    };
  }

  if (type === "customers") {
    return {
      columns: [
        { header: "Company Name", key: "companyName" },
        { header: "Industry", key: "industry" },
        { header: "Website", key: "website" },
        { header: "Contacts", key: "contactCount" },
        { header: "Active Deals", key: "activeDealCount" },
        { header: "Created At", key: "createdAt" },
      ],
      rows: rawRows,
    };
  }

  if (type === "sales") {
    return {
      columns: [
        { header: "Deal Name", key: "dealName" },
        { header: "Service/Product", key: "serviceProduct" },
        { header: "Deal Value", key: "dealValue" },
        { header: "Status", key: "closureStatus" },
        { header: "Expected Close", key: "expectedClosingDate" },
        { header: "Created At", key: "createdAt" },
      ],
      rows: rawRows,
    };
  }

  if (type === "lead-conversion") {
    return {
      columns: [
        { header: "Source", key: "source" },
        { header: "Total Leads", key: "totalLeads" },
        { header: "Qualified", key: "qualifiedCount" },
        { header: "Converted", key: "convertedCount" },
        { header: "Conversion %", key: "conversionPct" },
        { header: "Won Revenue", key: "wonRevenue" },
      ],
      rows: rawRows,
    };
  }

  if (type === "follow-ups") {
    return {
      columns: [
        { header: "Task Title", key: "taskTitle" },
        { header: "Type", key: "taskType" },
        { header: "Priority", key: "priority" },
        { header: "Status", key: "status" },
        { header: "Due At", key: "dueAt" },
      ],
      rows: rawRows,
    };
  }

  return {
    columns: [
      { header: "Employee", key: "fullName" },
      { header: "Department", key: "department" },
      { header: "Leads Handled", key: "leadsHandled" },
      { header: "Open Deals", key: "openDealsCount" },
      { header: "Open Pipeline", key: "openPipelineValue" },
      { header: "Won Deals", key: "wonDealsCount" },
      { header: "Won Revenue", key: "wonRevenue" },
      { header: "Win Rate %", key: "winRatePct" },
      { header: "Tasks Completed", key: "tasksCompleted" },
      { header: "Tasks Overdue", key: "tasksOverdue" },
      { header: "Interactions", key: "interactionsLogged" },
    ],
    rows: rawRows,
  };
}
