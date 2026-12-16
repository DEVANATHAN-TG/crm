import {
  canAccessRecord,
  getDirectReportIds,
  getScope,
  getSubordinateIds,
  hasAction,
} from '@/store/rbac';
import { getScopeVisibleEmployees } from '@/components/dashboard/dashboardFilters';
import { formatCurrency, isTaskOverdue } from '@/lib/formatters';
import type { Deal, Lead, TaskItem } from '@/types/crm';
import type {
  DashboardWidgetDefinition,
  DashboardWidgetId,
  WidgetDataContext,
  WidgetPeriod,
} from './types';

function isWithinPeriod(
  isoString: string | undefined,
  period: WidgetPeriod,
  nowMs: number | null
): boolean {
  if (!isoString) return false;
  if (nowMs == null) return true;
  const ts = Date.parse(isoString);
  if (Number.isNaN(ts)) return false;

  const days = period === '7d' ? 7 : period === '30d' ? 30 : 183;
  const cutoff = nowMs - days * 86_400_000;
  return ts >= cutoff && ts <= nowMs + 86_400_000;
}

function getMonthComparison(
  items: Array<{ date?: string; value: number }>,
  nowMs: number | null,
  formatDelta: (pct: number) => string
): { comparison: string | null; comparisonPositive: boolean | null } {
  if (nowMs == null) return { comparison: null, comparisonPositive: null };

  const now = new Date(nowMs);
  const currYear = now.getFullYear();
  const currMonth = now.getMonth();
  const prevDate = new Date(currYear, currMonth - 1, 1);
  const prevYear = prevDate.getFullYear();
  const prevMonth = prevDate.getMonth();

  let currentTotal = 0;
  let previousTotal = 0;

  for (const item of items) {
    if (!item.date) continue;
    const d = new Date(item.date);
    if (Number.isNaN(d.getTime())) continue;
    if (d.getFullYear() === currYear && d.getMonth() === currMonth) {
      currentTotal += item.value;
    } else if (d.getFullYear() === prevYear && d.getMonth() === prevMonth) {
      previousTotal += item.value;
    }
  }

  if (previousTotal <= 0) {
    return { comparison: null, comparisonPositive: null };
  }

  const pct = Math.round(((currentTotal - previousTotal) / previousTotal) * 100);
  return {
    comparison: formatDelta(pct),
    comparisonPositive: pct >= 0,
  };
}

function getScopedLeads(ctx: WidgetDataContext): Lead[] {
  return ctx.leads.filter(
    (lead) =>
      !lead.isArchived &&
      canAccessRecord({
        permissions: ctx.permissions,
        currentUserId: ctx.currentUserId,
        module: 'Leads',
        ownerId: lead.createdBy,
        assignedToId: lead.assignedEmployeeId,
        reportingHierarchy: ctx.reportingHierarchy,
        employees: ctx.employees,
      })
  );
}

function getScopedDeals(
  ctx: WidgetDataContext,
  module: 'Deals' | 'Reports' = 'Deals'
): Deal[] {
  return ctx.deals.filter(
    (deal) =>
      !deal.isArchived &&
      canAccessRecord({
        permissions: ctx.permissions,
        currentUserId: ctx.currentUserId,
        module,
        ownerId: deal.assignedEmployeeId,
        assignedToId: deal.assignedEmployeeId,
        reportingHierarchy: ctx.reportingHierarchy,
        employees: ctx.employees,
      })
  );
}

function getScopedTasks(ctx: WidgetDataContext): TaskItem[] {
  return ctx.tasks.filter(
    (task) =>
      !task.isArchived &&
      canAccessRecord({
        permissions: ctx.permissions,
        currentUserId: ctx.currentUserId,
        module: 'Tasks',
        ownerId: task.assignedEmployeeId,
        assignedToId: task.assignedEmployeeId,
        reportingHierarchy: ctx.reportingHierarchy,
        employees: ctx.employees,
      })
  );
}

export const WIDGET_REGISTRY: DashboardWidgetDefinition[] = [
  // ==========================================
  // A) NUMBERS (STAT CARDS)
  // ==========================================
  {
    id: 'totalLeads',
    title: 'Total Leads',
    description: 'Active leads accessible in your scope.',
    category: 'number',
    chartType: 'number',
    canAccess: (perms) => hasAction(perms, 'Leads', 'View'),
    computeNumber: (ctx) => {
      const scoped = getScopedLeads(ctx);
      const { comparison, comparisonPositive } = getMonthComparison(
        scoped.map((l) => ({ date: l.createdAt, value: 1 })),
        ctx.nowMs,
        (pct) => `${pct >= 0 ? '+' : ''}${pct}% vs last month`
      );
      return {
        value: scoped.length.toLocaleString('en-IN'),
        label: 'Active leads',
        comparison,
        comparisonPositive,
        isEmpty: scoped.length === 0,
      };
    },
  },
  {
    id: 'totalIncome',
    title: 'Total Income',
    description: 'Total value of won deals in your permitted scope.',
    category: 'number',
    chartType: 'number',
    canAccess: (perms) =>
      hasAction(perms, 'Reports', 'View') && hasAction(perms, 'Deals', 'View'),
    computeNumber: (ctx) => {
      const wonDeals = getScopedDeals(ctx, 'Reports').filter(
        (d) => d.closureStatus === 'Won'
      );
      const total = wonDeals.reduce((sum, d) => sum + d.dealValue, 0);
      const { comparison, comparisonPositive } = getMonthComparison(
        wonDeals.map((d) => ({
          date: d.closedAt ?? d.updatedAt ?? d.createdAt,
          value: d.dealValue,
        })),
        ctx.nowMs,
        (pct) => `${pct >= 0 ? '+' : ''}${pct}% vs last month`
      );
      return {
        value: formatCurrency(total, ctx.currencyCode),
        label: `${wonDeals.length} won ${wonDeals.length === 1 ? 'deal' : 'deals'}`,
        comparison,
        comparisonPositive,
        isEmpty: wonDeals.length === 0,
      };
    },
  },
  {
    id: 'activeEmployees',
    title: 'Employees',
    description: 'Active team members in your visibility scope.',
    category: 'number',
    chartType: 'number',
    canAccess: (perms) => hasAction(perms, 'Employees', 'View'),
    computeNumber: (ctx) => {
      const scope = getScope(ctx.permissions, 'Employees');
      const directIds = getDirectReportIds(
        ctx.currentUserId,
        ctx.reportingHierarchy,
        ctx.employees
      );
      const subIds = getSubordinateIds(
        ctx.currentUserId,
        ctx.reportingHierarchy,
        ctx.employees
      );
      const visible = getScopeVisibleEmployees(
        ctx.employees,
        scope,
        ctx.currentUserId,
        directIds,
        subIds
      ).filter((e) => e.accountStatus === 'Active');

      return {
        value: visible.length.toLocaleString('en-IN'),
        label: 'Active employees',
        comparison: null,
        comparisonPositive: null,
        isEmpty: visible.length === 0,
      };
    },
  },
  {
    id: 'openPipelineValue',
    title: 'Open Pipeline Value',
    description: 'Combined value of currently open deals.',
    category: 'number',
    chartType: 'number',
    canAccess: (perms) => hasAction(perms, 'Deals', 'View'),
    computeNumber: (ctx) => {
      const openDeals = getScopedDeals(ctx, 'Deals').filter(
        (d) => d.closureStatus === 'Open'
      );
      const total = openDeals.reduce((sum, d) => sum + d.dealValue, 0);
      return {
        value: formatCurrency(total, ctx.currencyCode),
        label: `${openDeals.length} open ${openDeals.length === 1 ? 'deal' : 'deals'}`,
        comparison: null,
        comparisonPositive: null,
        isEmpty: openDeals.length === 0,
      };
    },
  },
  {
    id: 'conversionRate',
    title: 'Conversion Rate',
    description: 'Percentage of leads converted to deals or won.',
    category: 'number',
    chartType: 'number',
    canAccess: (perms) =>
      hasAction(perms, 'Leads', 'View') && hasAction(perms, 'Deals', 'View'),
    computeNumber: (ctx) => {
      const scoped = getScopedLeads(ctx);
      if (scoped.length === 0) {
        return {
          value: '0%',
          label: 'No leads in view',
          comparison: null,
          comparisonPositive: null,
          isEmpty: true,
        };
      }
      const converted = scoped.filter(
        (l) => Boolean(l.convertedAt) || l.leadStatus === 'Won'
      ).length;
      const rate = Math.round((converted / scoped.length) * 100);
      return {
        value: `${rate}%`,
        label: `${converted} of ${scoped.length} leads`,
        comparison: null,
        comparisonPositive: null,
        isEmpty: false,
      };
    },
  },
  {
    id: 'overdueTasks',
    title: 'Overdue Tasks',
    description: 'Open tasks past their due date.',
    category: 'number',
    chartType: 'number',
    canAccess: (perms) => hasAction(perms, 'Tasks', 'View'),
    computeNumber: (ctx) => {
      const scoped = getScopedTasks(ctx);
      const overdue = scoped.filter((t) =>
        isTaskOverdue(t.dueAt, t.status, ctx.nowMs)
      );
      return {
        value: overdue.length.toLocaleString('en-IN'),
        label: `Of ${scoped.length} active ${scoped.length === 1 ? 'task' : 'tasks'}`,
        comparison: null,
        comparisonPositive: null,
        isEmpty: scoped.length === 0,
      };
    },
  },

  // ==========================================
  // B) GRAPHS
  // ==========================================
  {
    id: 'leadsByStatus',
    title: 'Leads by Status',
    description: 'Distribution of leads across pipeline statuses.',
    category: 'graph',
    chartType: 'donut',
    defaultPeriod: '30d',
    canAccess: (perms) => hasAction(perms, 'Leads', 'View'),
    computeGraph: (ctx, period) => {
      const scoped = getScopedLeads(ctx).filter((l) =>
        isWithinPeriod(l.createdAt, period, ctx.nowMs)
      );
      const counts = new Map<string, number>();
      for (const lead of scoped) {
        counts.set(lead.leadStatus, (counts.get(lead.leadStatus) ?? 0) + 1);
      }
      const points = Array.from(counts.entries())
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value);
      return {
        points,
        valueFormat: 'number',
        seriesLabels: { primary: 'Leads' },
      };
    },
  },
  {
    id: 'leadsBySource',
    title: 'Leads by Source',
    description: 'Lead volume grouped by acquisition source.',
    category: 'graph',
    chartType: 'bar',
    defaultPeriod: '30d',
    canAccess: (perms) => hasAction(perms, 'Leads', 'View'),
    computeGraph: (ctx, period) => {
      const scoped = getScopedLeads(ctx).filter((l) =>
        isWithinPeriod(l.createdAt, period, ctx.nowMs)
      );
      const counts = new Map<string, number>();
      for (const lead of scoped) {
        const key = lead.leadSource || 'Other';
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      const points = Array.from(counts.entries())
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value);
      return {
        points,
        valueFormat: 'number',
        seriesLabels: { primary: 'Leads' },
      };
    },
  },
  {
    id: 'revenueTrend',
    title: 'Revenue Trend',
    description: 'Won deal revenue trend over the selected period.',
    category: 'graph',
    chartType: 'line',
    defaultPeriod: '6m',
    canAccess: (perms) =>
      hasAction(perms, 'Reports', 'View') && hasAction(perms, 'Deals', 'View'),
    computeGraph: (ctx, period) => {
      const wonDeals = getScopedDeals(ctx, 'Reports').filter(
        (d) => d.closureStatus === 'Won'
      );
      const refNow = ctx.nowMs != null ? new Date(ctx.nowMs) : new Date();

      if (period === '6m') {
        const buckets: Array<{ key: string; name: string; value: number }> = [];
        for (let i = 5; i >= 0; i--) {
          const d = new Date(refNow.getFullYear(), refNow.getMonth() - i, 1);
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          const name = d.toLocaleDateString('en-IN', { month: 'short' });
          buckets.push({ key, name, value: 0 });
        }

        const bucketMap = new Map(buckets.map((b) => [b.key, b]));
        for (const deal of wonDeals) {
          const dt = new Date(deal.closedAt ?? deal.updatedAt ?? deal.createdAt);
          if (Number.isNaN(dt.getTime())) continue;
          const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
          const bucket = bucketMap.get(key);
          if (bucket) {
            bucket.value += deal.dealValue;
          }
        }

        const hasAnyValue = buckets.some((b) => b.value > 0);
        return {
          points: hasAnyValue ? buckets.map(({ name, value }) => ({ name, value })) : [],
          valueFormat: 'currency',
          seriesLabels: { primary: 'Won Revenue' },
        };
      }

      const filtered = wonDeals.filter((d) =>
        isWithinPeriod(d.closedAt ?? d.updatedAt ?? d.createdAt, period, ctx.nowMs)
      );
      const byDay = new Map<string, number>();
      for (const deal of filtered) {
        const dt = new Date(deal.closedAt ?? deal.updatedAt ?? deal.createdAt);
        if (Number.isNaN(dt.getTime())) continue;
        const label = dt.toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
        });
        byDay.set(label, (byDay.get(label) ?? 0) + deal.dealValue);
      }

      return {
        points: Array.from(byDay.entries()).map(([name, value]) => ({
          name,
          value,
        })),
        valueFormat: 'currency',
        seriesLabels: { primary: 'Won Revenue' },
      };
    },
  },
  {
    id: 'dealsByStage',
    title: 'Deals by Stage',
    description: 'Deal count and value across pipeline stages.',
    category: 'graph',
    chartType: 'bar',
    defaultPeriod: '30d',
    canAccess: (perms) => hasAction(perms, 'Deals', 'View'),
    computeGraph: (ctx, period) => {
      const scopedDeals = getScopedDeals(ctx, 'Deals').filter((d) =>
        isWithinPeriod(d.createdAt, period, ctx.nowMs)
      );
      if (scopedDeals.length === 0) {
        return {
          points: [],
          valueFormat: 'currency',
          seriesLabels: { primary: 'Deal Value' },
        };
      }

      const stages = ctx.pipelines
        .filter((p) => !p.isArchived)
        .flatMap((p) => p.stages)
        .filter((s) => !s.isArchived)
        .sort((a, b) => a.stageOrder - b.stageOrder);

      const points = stages
        .map((stage) => {
          const matching = scopedDeals.filter((d) => d.dealStageId === stage.id);
          const totalValue = matching.reduce((sum, d) => sum + d.dealValue, 0);
          return {
            name: stage.stageName,
            value: totalValue,
            secondaryValue: matching.length,
          };
        })
        .filter((p) => p.value > 0 || (p.secondaryValue ?? 0) > 0);

      return {
        points,
        valueFormat: 'currency',
        seriesLabels: { primary: 'Deal Value', secondary: 'Deals' },
      };
    },
  },
  {
    id: 'employeePerformance',
    title: 'Employee Performance',
    description: 'Won deal value per employee in your scope.',
    category: 'graph',
    chartType: 'horizontalBar',
    defaultPeriod: '30d',
    canAccess: (perms) =>
      hasAction(perms, 'Reports', 'View') && hasAction(perms, 'Deals', 'View'),
    computeGraph: (ctx, period) => {
      const wonDeals = getScopedDeals(ctx, 'Reports').filter(
        (d) =>
          d.closureStatus === 'Won' &&
          isWithinPeriod(
            d.closedAt ?? d.updatedAt ?? d.createdAt,
            period,
            ctx.nowMs
          )
      );
      const totalsByEmp = new Map<string, number>();
      for (const deal of wonDeals) {
        if (!deal.assignedEmployeeId) continue;
        totalsByEmp.set(
          deal.assignedEmployeeId,
          (totalsByEmp.get(deal.assignedEmployeeId) ?? 0) + deal.dealValue
        );
      }
      const empMap = new Map(ctx.employees.map((e) => [e.id, e.fullName]));
      const points = Array.from(totalsByEmp.entries())
        .map(([empId, value]) => ({
          name: empMap.get(empId) ?? 'Unassigned',
          value,
        }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 8);

      return {
        points,
        valueFormat: 'currency',
        seriesLabels: { primary: 'Won Value' },
      };
    },
  },
  {
    id: 'tasksCompletedVsOverdue',
    title: 'Tasks Completed vs Overdue',
    description: 'Comparison of completed and overdue tasks.',
    category: 'graph',
    chartType: 'stackedBar',
    defaultPeriod: '30d',
    canAccess: (perms) => hasAction(perms, 'Tasks', 'View'),
    computeGraph: (ctx, period) => {
      const scoped = getScopedTasks(ctx).filter((t) =>
        isWithinPeriod(t.dueAt, period, ctx.nowMs)
      );
      if (scoped.length === 0) {
        return {
          points: [],
          valueFormat: 'number',
          seriesLabels: { primary: 'Completed', secondary: 'Overdue' },
        };
      }

      const buckets = new Map<string, { completed: number; overdue: number }>();
      for (const task of scoped) {
        const dt = new Date(task.dueAt);
        if (Number.isNaN(dt.getTime())) continue;
        const label =
          period === '6m'
            ? dt.toLocaleDateString('en-IN', { month: 'short' })
            : dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });

        const current = buckets.get(label) ?? { completed: 0, overdue: 0 };
        if (task.status === 'Completed') {
          current.completed += 1;
        } else if (isTaskOverdue(task.dueAt, task.status, ctx.nowMs)) {
          current.overdue += 1;
        }
        buckets.set(label, current);
      }

      const points = Array.from(buckets.entries())
        .filter(([, v]) => v.completed > 0 || v.overdue > 0)
        .map(([name, v]) => ({
          name,
          value: v.completed,
          secondaryValue: v.overdue,
        }));

      return {
        points,
        valueFormat: 'number',
        seriesLabels: { primary: 'Completed', secondary: 'Overdue' },
      };
    },
  },
];

export const WIDGET_REGISTRY_MAP: Record<
  DashboardWidgetId,
  DashboardWidgetDefinition
> = WIDGET_REGISTRY.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<DashboardWidgetId, DashboardWidgetDefinition>
);

export function getWidgetDefinition(
  id: DashboardWidgetId
): DashboardWidgetDefinition | undefined {
  return WIDGET_REGISTRY_MAP[id];
}
