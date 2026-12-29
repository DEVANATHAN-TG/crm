import { Types } from "mongoose";
import { AuthContext } from "@/server/auth/withAuth";
import {
  CompanyHistory,
  CustomerInteraction,
  Deal,
  DealHistory,
  Employee,
  InteractionEntityType,
  Lead,
  LeadHistory,
  Pipeline,
  PipelineStage,
  Task,
  Workspace,
} from "@/server/models";
import {
  assertAllowedEmployeeFilter,
  clampScope,
  getAllowedEmployeeIds,
  getScope,
  hasAction,
  requireAction,
  resolveAllowedEmployeeIdsForScope,
} from "@/server/rbac";
import { computeEmployeePerformanceMetrics } from "@/server/services/report.service";
import { VisibilityScope } from "@/server/types/rbac";
import { NotFoundError, ValidationError } from "@/server/utils/errors";
import { parseDateRange } from "@/server/utils/dateRange";

function decimalToNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  return Number(value.toString());
}

async function buildEffectiveScopeFilter(
  workspaceId: string,
  employeeId: string,
  scope: VisibilityScope,
  allowedIds: Types.ObjectId[],
  targetEmployeeId?: string
): Promise<Record<string, unknown>> {
  const workspaceObjId = new Types.ObjectId(workspaceId);
  const selfObjId = new Types.ObjectId(employeeId);

  if (targetEmployeeId) {
    const targetObjId = new Types.ObjectId(targetEmployeeId);
    if (scope === "OwnRecords") {
      return { workspaceId: workspaceObjId, createdBy: targetObjId };
    }
    return {
      workspaceId: workspaceObjId,
      $or: [{ createdBy: targetObjId }, { assignedEmployeeId: targetObjId }],
    };
  }

  if (scope === "AllWorkspaceRecords") {
    return { workspaceId: workspaceObjId };
  }

  if (scope === "OwnRecords") {
    return { workspaceId: workspaceObjId, createdBy: selfObjId };
  }

  if (scope === "AssignedRecords") {
    return {
      workspaceId: workspaceObjId,
      $or: [{ createdBy: selfObjId }, { assignedEmployeeId: selfObjId }],
    };
  }

  const matcher = allowedIds.length === 1 ? allowedIds[0] : { $in: allowedIds };
  return {
    workspaceId: workspaceObjId,
    $or: [{ createdBy: matcher }, { assignedEmployeeId: matcher }],
  };
}

export interface DashboardQueryInput {
  dateFrom?: string;
  dateTo?: string;
  viewScope?: VisibilityScope;
  pipelineId?: string;
  targetEmployeeId?: string;
}

export function getAllowedDashboardEmployeeIds(
  effectiveScope: VisibilityScope,
  callerId: string,
  directReportIds: string[],
  subordinateIds: string[],
  allActiveEmployeeIds: string[]
): string[] {
  return resolveAllowedEmployeeIdsForScope(
    effectiveScope,
    callerId,
    directReportIds,
    subordinateIds,
    allActiveEmployeeIds
  );
}

export async function getDashboardFilterOptions(ctx: AuthContext) {
  requireAction(ctx, "Dashboard", "View");

  const allowedIds = await getAllowedEmployeeIds(ctx, "Dashboard");

  const [pipelines, employees] = await Promise.all([
    Pipeline.find({
      workspaceId: ctx.workspaceId,
      isArchived: false,
    })
      .select("_id pipelineName isDefault")
      .sort({ isDefault: -1, pipelineName: 1 })
      .lean(),
    Employee.find({
      _id: { $in: allowedIds },
      workspaceId: ctx.workspaceId,
      isArchived: false,
    })
      .select("_id fullName")
      .sort({ fullName: 1 })
      .lean(),
  ]);

  const defaultPipe = pipelines.find((p) => p.isDefault) ?? pipelines[0];

  return {
    defaultPipelineId: defaultPipe ? defaultPipe._id.toString() : "",
    pipelines: pipelines.map((p) => ({
      id: p._id.toString(),
      name: p.pipelineName,
    })),
    employees: employees.map((e) => ({
      id: e._id.toString(),
      fullName: e.fullName,
    })),
  };
}

export async function getDashboardData(
  ctx: AuthContext,
  input: DashboardQueryInput
) {
  requireAction(ctx, "Dashboard", "View");

  const workspace = await Workspace.findById(ctx.workspaceId).lean();
  if (!workspace) {
    throw new NotFoundError("Workspace not found");
  }

  const timeZone = workspace.timeZone || "UTC";
  const now = new Date();
  // Dashboard defaults to today (workspace time zone) when dateFrom/dateTo are absent
  const todayParts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const tp: Record<string, string> = {};
  for (const p of todayParts) {
    if (p.type !== "literal") tp[p.type] = p.value;
  }
  const todayLabel = `${tp.year}-${tp.month}-${tp.day}`;
  const { from, toExclusive, fromLabel, toLabel } = parseDateRange(
    {
      dateFrom: input.dateFrom ?? todayLabel,
      dateTo: input.dateTo ?? todayLabel,
    },
    timeZone,
    now
  );

  const maxAllowedScope = getScope(ctx.permissions, "Dashboard");
  const effectiveScope = input.viewScope
    ? clampScope(input.viewScope, maxAllowedScope)
    : maxAllowedScope;

  const allowedStringIds = await assertAllowedEmployeeFilter(
    ctx,
    "Dashboard",
    input.targetEmployeeId,
    effectiveScope
  );

  const allowedObjectIds = allowedStringIds.map((id) => new Types.ObjectId(id));
  const baseScopeFilter = await buildEffectiveScopeFilter(
    ctx.workspaceId,
    ctx.employeeId,
    effectiveScope,
    allowedObjectIds,
    input.targetEmployeeId
  );

  const canViewLeads = hasAction(ctx.permissions, "Leads", "View");
  const canViewDeals = hasAction(ctx.permissions, "Deals", "View");
  const canViewTasks = hasAction(ctx.permissions, "Tasks", "View");
  const canViewCustomers = hasAction(ctx.permissions, "Customers", "View");
  const canViewReports = hasAction(ctx.permissions, "Reports", "View");

  const dateRangeFilter = { createdAt: { $gte: from, $lt: toExclusive } };
  const kpis: Record<string, number | null> = {};
  const response: Record<string, unknown> = {
    meta: {
      dateFrom: fromLabel,
      dateTo: toLabel,
      fromUtc: from.toISOString(),
      toExclusiveUtc: toExclusive.toISOString(),
      viewScope: effectiveScope,
      timeZone,
      currencyCode: workspace.currencyCode,
    },
    kpis,
  };

  // Leads widgets
  if (canViewLeads) {
    const leadMatch = {
      ...baseScopeFilter,
      ...dateRangeFilter,
      isArchived: false,
    };

    const [totalLeads, statusGroups, sourceGroups] = await Promise.all([
      Lead.countDocuments(leadMatch),
      Lead.aggregate<{ _id: string; count: number }>([
        { $match: leadMatch },
        { $group: { _id: "$leadStatus", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Lead.aggregate<{ _id: string; count: number }>([
        { $match: leadMatch },
        { $group: { _id: { $ifNull: ["$leadSource", "Unknown"] }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
    ]);

    kpis.totalLeads = totalLeads;
    response.leadStatusSummary = statusGroups.map((g) => ({
      status: g._id,
      count: g.count,
    }));
    response.leadSourceDistribution = sourceGroups.map((g) => ({
      source: g._id,
      count: g.count,
    }));
  }

  // Deals widgets
  if (canViewDeals) {
    if (input.pipelineId && !Types.ObjectId.isValid(input.pipelineId)) {
      throw new ValidationError("Invalid pipelineId");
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

    // Open Pipeline is a SNAPSHOT as of now (never filtered by date range)
    const openPipelineMatch: Record<string, unknown> = {
      ...baseScopeFilter,
      isArchived: false,
      closureStatus: "Open",
      ...(pipeline ? { pipelineId: pipeline._id } : {}),
    };

    // Won Revenue & Win Rate are based on closedAt in the selected date range
    const closedInRangeMatch: Record<string, unknown> = {
      ...baseScopeFilter,
      isArchived: false,
      closureStatus: { $in: ["Won", "Lost"] },
      closedAt: { $gte: from, $lt: toExclusive },
    };

    // Monthly sales trend always ignores date filter and shows the last 6 months
    const sixMonthsAgo = new Date(now.getTime() - 183 * 24 * 60 * 60 * 1000);
    const trendMatch: Record<string, unknown> = {
      ...baseScopeFilter,
      createdAt: { $gte: sixMonthsAgo, $lte: now },
      isArchived: false,
      ...(pipeline ? { pipelineId: pipeline._id } : {}),
    };

    const [openSummary, closedSummary, monthlyTrend] = await Promise.all([
      Deal.aggregate<{
        _id: null;
        count: number;
        totalValue: Types.Decimal128;
      }>([
        { $match: openPipelineMatch },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            totalValue: { $sum: "$dealValue" },
          },
        },
      ]),
      Deal.aggregate<{
        _id: string;
        count: number;
        totalValue: Types.Decimal128;
      }>([
        { $match: closedInRangeMatch },
        {
          $group: {
            _id: "$closureStatus",
            count: { $sum: 1 },
            totalValue: { $sum: "$dealValue" },
          },
        },
      ]),
      Deal.aggregate<{
        _id: { month: string; status: string };
        count: number;
        totalValue: Types.Decimal128;
      }>([
        { $match: trendMatch },
        {
          $group: {
            _id: {
              month: {
                $dateToString: {
                  format: "%Y-%m",
                  date: "$createdAt",
                  timezone: timeZone,
                },
              },
              status: "$closureStatus",
            },
            count: { $sum: 1 },
            totalValue: { $sum: "$dealValue" },
          },
        },
        { $sort: { "_id.month": 1 } },
      ]),
    ]);

    const openPipelineValue =
      openSummary.length > 0 ? decimalToNumber(openSummary[0].totalValue) : 0;
    let wonRevenue = 0;
    let wonCount = 0;
    let lostCount = 0;

    for (const row of closedSummary) {
      if (row._id === "Won") {
        wonRevenue = decimalToNumber(row.totalValue);
        wonCount = row.count;
      } else if (row._id === "Lost") {
        lostCount = row.count;
      }
    }

    const closedTotal = wonCount + lostCount;
    const winRatePct =
      closedTotal > 0 ? Math.round((wonCount / closedTotal) * 10000) / 100 : null;

    kpis.openPipelineValue = openPipelineValue;
    kpis.wonRevenue = wonRevenue;
    kpis.winRatePct = winRatePct;

    const monthlyMap = new Map<
      string,
      {
        month: string;
        openValue: number;
        wonValue: number;
        openCount: number;
        wonCount: number;
      }
    >();

    for (const row of monthlyTrend) {
      const m = row._id.month;
      const entry = monthlyMap.get(m) ?? {
        month: m,
        openValue: 0,
        wonValue: 0,
        openCount: 0,
        wonCount: 0,
      };
      if (row._id.status === "Open") {
        entry.openValue = decimalToNumber(row.totalValue);
        entry.openCount = row.count;
      } else if (row._id.status === "Won") {
        entry.wonValue = decimalToNumber(row.totalValue);
        entry.wonCount = row.count;
      }
      monthlyMap.set(m, entry);
    }

    response.monthlySales = Array.from(monthlyMap.values());

    if (pipeline) {
      const [stages, stageStats] = await Promise.all([
        PipelineStage.find({
          workspaceId: ctx.workspaceId,
          pipelineId: pipeline._id,
          isArchived: false,
        })
          .sort({ stageOrder: 1 })
          .lean(),
        Deal.aggregate<{
          _id: Types.ObjectId;
          count: number;
          totalValue: Types.Decimal128;
        }>([
          {
            $match: {
              ...openPipelineMatch,
              pipelineId: pipeline._id,
            },
          },
          {
            $group: {
              _id: "$dealStageId",
              count: { $sum: 1 },
              totalValue: { $sum: "$dealValue" },
            },
          },
        ]),
      ]);

      const statsByStage = new Map(
        stageStats.map((s) => [
          s._id.toString(),
          { count: s.count, totalValue: decimalToNumber(s.totalValue) },
        ])
      );

      response.pipelineOverview = {
        pipelineId: pipeline._id.toString(),
        pipelineName: pipeline.pipelineName,
        stages: stages.map((st) => {
          const stId = st._id.toString();
          const metrics = statsByStage.get(stId) ?? { count: 0, totalValue: 0 };
          return {
            stageId: stId,
            stageName: st.stageName,
            count: metrics.count,
            totalValue: metrics.totalValue,
          };
        }),
      };
    }
  }

  // Tasks widgets
  if (canViewTasks) {
    const rangeIncludesToday = from <= now && now < toExclusive;

    const [overdueTasksCount, rangeTasks, currentOverdueTasks] = await Promise.all([
      Task.countDocuments({
        ...baseScopeFilter,
        isArchived: false,
        status: { $in: ["Pending", "InProgress"] },
        dueAt: { $lt: now },
      }),
      Task.find({
        ...baseScopeFilter,
        isArchived: false,
        dueAt: { $gte: from, $lt: toExclusive },
      })
        .sort({ dueAt: 1 })
        .limit(10),
      rangeIncludesToday
        ? Task.find({
            ...baseScopeFilter,
            isArchived: false,
            status: { $in: ["Pending", "InProgress"] },
            dueAt: { $lt: now },
          })
            .sort({ dueAt: 1 })
            .limit(10)
        : Promise.resolve([]),
    ]);

    const seenIds = new Set<string>();
    const combined = [...rangeTasks, ...currentOverdueTasks].filter((t) => {
      const id = t._id.toString();
      if (seenIds.has(id)) return false;
      seenIds.add(id);
      return true;
    });
    // Open first, then completed/cancelled
    combined.sort((a, b) => {
      const aDone = a.status === "Completed" || a.status === "Cancelled" ? 1 : 0;
      const bDone = b.status === "Completed" || b.status === "Cancelled" ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return (a.dueAt?.getTime() ?? 0) - (b.dueAt?.getTime() ?? 0);
    });

    kpis.overdueTasksCount = overdueTasksCount;
    response.upcomingTasks = combined.slice(0, 10);
  }

  // Employee Performance widget (requires Reports.View, reuses report.service aggregation)
  if (canViewReports) {
    const perfTargetIds =
      effectiveScope === "OwnRecords" || effectiveScope === "AssignedRecords"
        ? [new Types.ObjectId(ctx.employeeId)]
        : input.targetEmployeeId
          ? [new Types.ObjectId(input.targetEmployeeId)]
          : allowedObjectIds;

    const [perfEmployees, { leadMap, taskMap, dealByEmp }] = await Promise.all([
      Employee.find({
        _id: { $in: perfTargetIds },
        workspaceId: ctx.workspaceId,
        isArchived: false,
      })
        .select("fullName")
        .lean(),
      computeEmployeePerformanceMetrics({
        workspaceId: ctx.workspaceId,
        employeeIds: perfTargetIds,
        from,
        toExclusive,
        now,
        includeLeads: canViewLeads,
        includeDeals: canViewDeals,
        includeTasks: canViewTasks,
        includeInteractions: false,
      }),
    ]);

    response.employeePerformance = perfEmployees
      .map((emp) => {
        const id = emp._id.toString();
        const deals = dealByEmp.get(id);
        const tasks = taskMap.get(id);
        return {
          employeeId: id,
          fullName: emp.fullName,
          leadsAssigned: leadMap.get(id) ?? 0,
          dealsWon: deals?.wonDealsCount ?? 0,
          wonRevenue: deals?.wonRevenue ?? 0,
          openTasks: tasks?.open ?? 0,
          overdueTasks: tasks?.overdue ?? 0,
        };
      })
      .sort(
        (a, b) =>
          b.wonRevenue - a.wonRevenue ||
          b.dealsWon - a.dealsWon ||
          a.fullName.localeCompare(b.fullName)
      )
      .slice(0, 5);
  }

  // Recent activities (histories + interactions from permitted modules, max 10)
  const activityPromises: Promise<
    Array<{ kind: string; timestamp: Date; item: unknown }>
  >[] = [];

  if (canViewLeads) {
    activityPromises.push(
      LeadHistory.find({
        workspaceId: ctx.workspaceId,
        createdAt: { $gte: from, $lt: toExclusive },
      })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean()
        .then((rows) =>
          rows.map((r) => ({ kind: "lead_history", timestamp: r.createdAt, item: r }))
        )
    );
  }
  if (canViewCustomers) {
    activityPromises.push(
      CompanyHistory.find({
        workspaceId: ctx.workspaceId,
        createdAt: { $gte: from, $lt: toExclusive },
      })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean()
        .then((rows) =>
          rows.map((r) => ({ kind: "company_history", timestamp: r.createdAt, item: r }))
        )
    );
  }
  if (canViewDeals) {
    activityPromises.push(
      DealHistory.find({
        workspaceId: ctx.workspaceId,
        createdAt: { $gte: from, $lt: toExclusive },
      })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean()
        .then((rows) =>
          rows.map((r) => ({ kind: "deal_history", timestamp: r.createdAt, item: r }))
        )
    );
  }
  if (canViewLeads || canViewCustomers) {
    const allowedEntityTypes: InteractionEntityType[] = [];
    if (canViewLeads) allowedEntityTypes.push("Lead");
    if (canViewCustomers) allowedEntityTypes.push("Company");

    activityPromises.push(
      CustomerInteraction.find({
        workspaceId: ctx.workspaceId,
        entityType: { $in: allowedEntityTypes },
        occurredAt: { $gte: from, $lt: toExclusive },
      })
        .sort({ occurredAt: -1 })
        .limit(10)
        .lean()
        .then((rows) =>
          rows.map((r) => ({ kind: "interaction", timestamp: r.occurredAt, item: r }))
        )
    );
  }

  const activityBatches = await Promise.all(activityPromises);
  response.recentActivities = activityBatches
    .flat()
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 10);

  return response;
}
