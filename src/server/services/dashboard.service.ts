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
  clampScope,
  getDirectReportIds,
  getScope,
  getSubordinateIds,
  hasAction,
  requireAction,
} from "@/server/rbac";
import { VisibilityScope } from "@/server/types/rbac";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/utils/errors";
import { getDayBoundsInTimeZone, getMonthStartInTimeZone } from "@/server/utils/time";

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
  const defaultFrom = getMonthStartInTimeZone(timeZone, now);
  const defaultTo = now;

  const dateFrom = input.dateFrom ? new Date(input.dateFrom) : defaultFrom;
  const dateTo = input.dateTo ? new Date(input.dateTo) : defaultTo;

  if (Number.isNaN(dateFrom.getTime()) || Number.isNaN(dateTo.getTime())) {
    throw new ValidationError("Invalid dateFrom or dateTo");
  }
  if (dateFrom > dateTo) {
    throw new ValidationError("dateFrom must be before or equal to dateTo");
  }

  const maxAllowedScope = getScope(ctx.permissions, "Dashboard");
  const effectiveScope = input.viewScope
    ? clampScope(input.viewScope, maxAllowedScope)
    : maxAllowedScope;

  let allowedStringIds: string[] = [ctx.employeeId];
  if (effectiveScope === "DirectReports") {
    const direct = await getDirectReportIds(ctx.workspaceId, ctx.employeeId);
    allowedStringIds = [ctx.employeeId, ...direct];
  } else if (effectiveScope === "SubordinateHierarchy") {
    const subs = await getSubordinateIds(ctx.workspaceId, ctx.employeeId);
    allowedStringIds = [ctx.employeeId, ...subs];
  } else if (effectiveScope === "AllWorkspaceRecords") {
    const allEmps = await Employee.find({
      workspaceId: ctx.workspaceId,
      isArchived: false,
    })
      .select("_id")
      .lean();
    allowedStringIds = allEmps.map((e) => e._id.toString());
  }

  if (input.targetEmployeeId) {
    if (!Types.ObjectId.isValid(input.targetEmployeeId)) {
      throw new ValidationError("Invalid targetEmployeeId");
    }
    if (!allowedStringIds.includes(input.targetEmployeeId)) {
      throw new ForbiddenError(
        "targetEmployeeId is outside your allowed visibility scope"
      );
    }
  }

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

  const dateRangeFilter = { createdAt: { $gte: dateFrom, $lte: dateTo } };
  const kpis: Record<string, number> = {};
  const response: Record<string, unknown> = {
    meta: {
      dateFrom: dateFrom.toISOString(),
      dateTo: dateTo.toISOString(),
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

    const dealMatch = {
      ...baseScopeFilter,
      ...dateRangeFilter,
      isArchived: false,
    };

    const [dealSummary, monthlyTrend] = await Promise.all([
      Deal.aggregate<{
        _id: string;
        count: number;
        totalValue: Types.Decimal128;
      }>([
        { $match: dealMatch },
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
        { $match: dealMatch },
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

    let openPipelineValue = 0;
    let wonRevenue = 0;
    let wonCount = 0;
    let lostCount = 0;

    for (const row of dealSummary) {
      if (row._id === "Open") {
        openPipelineValue = decimalToNumber(row.totalValue);
      } else if (row._id === "Won") {
        wonRevenue = decimalToNumber(row.totalValue);
        wonCount = row.count;
      } else if (row._id === "Lost") {
        lostCount = row.count;
      }
    }

    const closedTotal = wonCount + lostCount;
    const winRatePct =
      closedTotal > 0 ? Math.round((wonCount / closedTotal) * 10000) / 100 : 0;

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
              ...dealMatch,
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
    const { endOfDay } = getDayBoundsInTimeZone(timeZone, now);

    const [overdueTasksCount, upcomingTasks] = await Promise.all([
      Task.countDocuments({
        ...baseScopeFilter,
        isArchived: false,
        status: { $in: ["Pending", "InProgress"] },
        dueAt: { $lt: now },
      }),
      Task.find({
        ...baseScopeFilter,
        isArchived: false,
        status: { $in: ["Pending", "InProgress"] },
        dueAt: { $lte: endOfDay },
      })
        .sort({ dueAt: 1 })
        .limit(10),
    ]);

    kpis.overdueTasksCount = overdueTasksCount;
    response.upcomingTasks = upcomingTasks;
  }

  // Recent activities (histories + interactions from permitted modules, max 10)
  const activityPromises: Promise<
    Array<{ kind: string; timestamp: Date; item: unknown }>
  >[] = [];

  if (canViewLeads) {
    activityPromises.push(
      LeadHistory.find({ workspaceId: ctx.workspaceId })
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
      CompanyHistory.find({ workspaceId: ctx.workspaceId })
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
      DealHistory.find({ workspaceId: ctx.workspaceId })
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
