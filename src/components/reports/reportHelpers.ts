import {
  CustomerInteraction,
  Deal,
  Employee,
  Lead,
  Pipeline,
  TaskItem,
} from '@/types/crm';
import { isTaskOverdue } from '@/lib/formatters';
import { CustomDateRange } from '@/components/dashboard/dashboardFilters';

export type ReportDatePreset =
  | '7d'
  | '30d'
  | 'quarter'
  | 'ytd'
  | 'all'
  | 'custom';

export const REPORT_DATE_OPTIONS: {
  value: Exclude<ReportDatePreset, 'custom'>;
  label: string;
}[] = [
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: 'quarter', label: 'This Quarter' },
  { value: 'ytd', label: 'Year to Date' },
  { value: 'all', label: 'All Time' },
];

export type ReportTabKey = 'revenue' | 'funnel' | 'employees' | 'hygiene';

export type ReportCategory =
  | 'Leads'
  | 'Customers'
  | 'Sales'
  | 'EmployeePerformance'
  | 'LeadConversion'
  | 'FollowUps';

export const REPORT_CATEGORY_OPTIONS: {
  value: ReportCategory;
  label: string;
}[] = [
  { value: 'Leads', label: 'Leads' },
  { value: 'Customers', label: 'Customers' },
  { value: 'Sales', label: 'Sales' },
  { value: 'EmployeePerformance', label: 'EmployeePerformance' },
  { value: 'LeadConversion', label: 'LeadConversion' },
  { value: 'FollowUps', label: 'FollowUps' },
];

export interface RevenueTrendPoint {
  monthKey: string;
  label: string;
  wonValue: number;
  openValue: number;
}

export interface StageBreakdownPoint {
  stageName: string;
  dealCount: number;
  totalValue: number;
  weightedValue: number;
}

export type LeadFunnelStage =
  | 'New'
  | 'Contacted'
  | 'Qualified'
  | 'Converted'
  | 'Lost';

export interface LeadFunnelPoint {
  stage: LeadFunnelStage;
  count: number;
  pctOfTotal: number;
}

export interface LeadSourcePoint {
  source: string;
  totalLeads: number;
  qualifiedCount: number;
  convertedCount: number;
  conversionPct: number;
  wonRevenue: number;
}

export interface EmployeeLeaderboardRow {
  employeeId: string;
  fullName: string;
  designation: string;
  department: string;
  leadsHandled: number;
  openDealsCount: number;
  openPipelineValue: number;
  wonDealsCount: number;
  wonRevenue: number;
  lostDealsCount: number;
  winRatePct: number;
  tasksCompleted: number;
  tasksOverdue: number;
  interactionsLogged: number;
}

export interface LostReasonPoint {
  reason: string;
  count: number;
  lostValue: number;
}

export interface ChannelBreakdownPoint {
  channel: CustomerInteraction['channel'];
  count: number;
}

export interface TaskHealthPoint {
  status: 'Overdue' | 'Pending' | 'In Progress' | 'Completed' | 'Cancelled';
  count: number;
}

export interface HygieneData {
  channels: ChannelBreakdownPoint[];
  taskHealth: TaskHealthPoint[];
}

export interface ReportCsvData {
  revenueTrend?: RevenueTrendPoint[];
  stageBreakdown?: StageBreakdownPoint[];
  leadFunnel?: LeadFunnelPoint[];
  leadSources?: LeadSourcePoint[];
  leaderboard?: EmployeeLeaderboardRow[];
  lostReasons?: LostReasonPoint[];
  hygiene?: HygieneData;
}

function parseLocalDateInput(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const d = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3])
  );
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Checks whether an ISO timestamp falls within the selected report date range preset or custom range.
 * Returns true when `nowMs == null` or `preset === 'all'` for deterministic SSR/prerender.
 */
export function matchesReportDateRange(
  isoString: string | undefined,
  preset: ReportDatePreset,
  nowMs: number | null,
  customRange?: CustomDateRange
): boolean {
  if (preset === 'all') return true;

  if (preset === 'custom') {
    const hasStart = Boolean(customRange?.startDate);
    const hasEnd = Boolean(customRange?.endDate);
    if (!hasStart && !hasEnd) return true;
    if (!isoString) return false;

    const target = new Date(isoString);
    if (Number.isNaN(target.getTime())) return false;

    if (customRange?.startDate) {
      const start = parseLocalDateInput(customRange.startDate);
      if (start && target < start) return false;
    }
    if (customRange?.endDate) {
      const end = parseLocalDateInput(customRange.endDate);
      if (end) {
        end.setDate(end.getDate() + 1);
        if (target >= end) return false;
      }
    }
    return true;
  }

  if (nowMs == null) return true;
  if (!isoString) return false;

  const target = new Date(isoString);
  if (Number.isNaN(target.getTime())) return false;

  const now = new Date(nowMs);
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );

  if (preset === '7d') {
    const cutoff = new Date(startOfToday);
    cutoff.setDate(cutoff.getDate() - 7);
    return target >= cutoff;
  }

  if (preset === '30d') {
    const cutoff = new Date(startOfToday);
    cutoff.setDate(cutoff.getDate() - 30);
    return target >= cutoff;
  }

  if (preset === 'quarter') {
    const quarterStartMonth = Math.floor(now.getMonth() / 3) * 3;
    const quarterStart = new Date(now.getFullYear(), quarterStartMonth, 1);
    return target >= quarterStart;
  }

  // 'ytd'
  const ytdStart = new Date(now.getFullYear(), 0, 1);
  return target >= ytdStart;
}

/**
 * Aggregates non-archived deals into monthly Won vs. Open revenue buckets sorted chronologically.
 */
export function buildRevenueTrendData(deals: Deal[]): RevenueTrendPoint[] {
  const buckets = new Map<string, RevenueTrendPoint>();

  for (const deal of deals) {
    if (deal.isArchived) continue;
    const dateStr =
      deal.closureStatus === 'Won' && deal.closedAt
        ? deal.closedAt
        : deal.createdAt;
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) continue;

    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      '0'
    )}`;
    const label = d.toLocaleDateString('en-US', {
      month: 'short',
      year: '2-digit',
    });

    const existing = buckets.get(monthKey) ?? {
      monthKey,
      label,
      wonValue: 0,
      openValue: 0,
    };

    if (deal.closureStatus === 'Won') {
      existing.wonValue += deal.dealValue;
    } else if (deal.closureStatus === 'Open') {
      existing.openValue += deal.dealValue;
    }

    buckets.set(monthKey, existing);
  }

  return Array.from(buckets.values()).sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey)
  );
}

/**
 * Computes deal count, total value, and probability-weighted value per pipeline stage.
 */
export function buildStageBreakdownData(
  deals: Deal[],
  pipelines: Pipeline[],
  selectedPipelineId: string
): StageBreakdownPoint[] {
  const activePipelines = pipelines.filter((p) => !p.isArchived);
  const targetPipelines =
    selectedPipelineId === 'all' || !selectedPipelineId
      ? activePipelines
      : activePipelines.filter((p) => p.id === selectedPipelineId);

  const stages = targetPipelines
    .flatMap((p) => p.stages)
    .filter((s) => !s.isArchived)
    .sort((a, b) => a.stageOrder - b.stageOrder);

  const activeDeals = deals.filter((d) => !d.isArchived);

  return stages.map((stage) => {
    const stageDeals = activeDeals.filter((d) => d.dealStageId === stage.id);
    const totalValue = stageDeals.reduce((sum, d) => sum + d.dealValue, 0);
    const probability =
      stage.probability ??
      (stage.stageCategory === 'Won'
        ? 100
        : stage.stageCategory === 'Lost'
          ? 0
          : 50);
    const weightedValue = Math.round(totalValue * (probability / 100));

    return {
      stageName: stage.stageName,
      dealCount: stageDeals.length,
      totalValue,
      weightedValue,
    };
  });
}

const LEAD_FUNNEL_ORDER: LeadFunnelStage[] = [
  'New',
  'Contacted',
  'Qualified',
  'Converted',
  'Lost',
];

function classifyLeadFunnelStage(lead: Lead): LeadFunnelStage {
  if (lead.leadStatus === 'Lost') return 'Lost';
  if (lead.convertedAt || lead.leadStatus === 'Won') return 'Converted';
  if (
    lead.leadStatus === 'Qualified' ||
    lead.leadStatus === 'Proposal Sent' ||
    lead.leadStatus === 'Negotiation'
  ) {
    return 'Qualified';
  }
  if (lead.leadStatus === 'Contacted') return 'Contacted';
  return 'New';
}

/**
 * Builds the 5-stage Lead Funnel distribution across New, Contacted, Qualified, Converted, and Lost.
 */
export function buildLeadFunnelData(leads: Lead[]): LeadFunnelPoint[] {
  const activeLeads = leads.filter((l) => !l.isArchived);
  const counts = new Map<LeadFunnelStage, number>(
    LEAD_FUNNEL_ORDER.map((stage) => [stage, 0])
  );

  for (const lead of activeLeads) {
    const stage = classifyLeadFunnelStage(lead);
    counts.set(stage, (counts.get(stage) ?? 0) + 1);
  }

  const total = activeLeads.length;
  return LEAD_FUNNEL_ORDER.map((stage) => {
    const count = counts.get(stage) ?? 0;
    const pctOfTotal =
      total > 0 ? Math.round((count / total) * 1000) / 10 : 0;
    return { stage, count, pctOfTotal };
  });
}

/**
 * Computes lead volume, qualification, conversion rate, and won deal revenue by lead source.
 */
export function buildLeadSourceData(
  leads: Lead[],
  deals: Deal[]
): LeadSourcePoint[] {
  const activeLeads = leads.filter((l) => !l.isArchived);
  const wonDeals = deals.filter(
    (d) => !d.isArchived && d.closureStatus === 'Won'
  );
  const wonDealById = new Map<string, Deal>(wonDeals.map((d) => [d.id, d]));

  interface SourceAcc {
    totalLeads: number;
    qualifiedCount: number;
    convertedCount: number;
    leadIds: Set<string>;
    convertedDealIds: Set<string>;
  }

  const bySource = new Map<string, SourceAcc>();

  for (const lead of activeLeads) {
    const source = lead.leadSource?.trim() || 'Unknown';
    const acc = bySource.get(source) ?? {
      totalLeads: 0,
      qualifiedCount: 0,
      convertedCount: 0,
      leadIds: new Set<string>(),
      convertedDealIds: new Set<string>(),
    };

    acc.totalLeads += 1;
    acc.leadIds.add(lead.id);

    const isConverted = Boolean(lead.convertedAt) || lead.leadStatus === 'Won';
    const isQualified =
      isConverted ||
      lead.leadStatus === 'Qualified' ||
      lead.leadStatus === 'Proposal Sent' ||
      lead.leadStatus === 'Negotiation';

    if (isQualified) acc.qualifiedCount += 1;
    if (isConverted) acc.convertedCount += 1;
    if (lead.convertedDealId) acc.convertedDealIds.add(lead.convertedDealId);

    bySource.set(source, acc);
  }

  const results: LeadSourcePoint[] = [];

  for (const [source, acc] of bySource.entries()) {
    const countedDealIds = new Set<string>();
    let wonRevenue = 0;

    for (const deal of wonDeals) {
      const linkedByLead =
        deal.relatedLeadId != null && acc.leadIds.has(deal.relatedLeadId);
      const linkedByConverted = acc.convertedDealIds.has(deal.id);
      if ((linkedByLead || linkedByConverted) && !countedDealIds.has(deal.id)) {
        countedDealIds.add(deal.id);
        wonRevenue += deal.dealValue;
      }
    }

    for (const dealId of acc.convertedDealIds) {
      if (!countedDealIds.has(dealId)) {
        const deal = wonDealById.get(dealId);
        if (deal) {
          countedDealIds.add(deal.id);
          wonRevenue += deal.dealValue;
        }
      }
    }

    const conversionPct =
      acc.totalLeads > 0
        ? Math.round((acc.convertedCount / acc.totalLeads) * 1000) / 10
        : 0;

    results.push({
      source,
      totalLeads: acc.totalLeads,
      qualifiedCount: acc.qualifiedCount,
      convertedCount: acc.convertedCount,
      conversionPct,
      wonRevenue,
    });
  }

  return results.sort(
    (a, b) => b.totalLeads - a.totalLeads || b.wonRevenue - a.wonRevenue
  );
}

/**
 * Builds per-employee performance metrics across leads, deals, tasks, and interactions.
 */
export function buildEmployeeLeaderboard(
  employees: Employee[],
  leads: Lead[],
  deals: Deal[],
  tasks: TaskItem[],
  interactions: CustomerInteraction[],
  nowMs: number | null
): EmployeeLeaderboardRow[] {
  const activeEmployees = employees.filter((e) => !e.isArchived);
  const activeLeads = leads.filter((l) => !l.isArchived);
  const activeDeals = deals.filter((d) => !d.isArchived);
  const activeTasks = tasks.filter((t) => !t.isArchived);

  const rows: EmployeeLeaderboardRow[] = activeEmployees.map((emp) => {
    const leadsHandled = activeLeads.filter(
      (l) =>
        l.assignedEmployeeId === emp.id ||
        (!l.assignedEmployeeId && l.createdBy === emp.id)
    ).length;

    const empDeals = activeDeals.filter((d) => d.assignedEmployeeId === emp.id);
    let openDealsCount = 0;
    let openPipelineValue = 0;
    let wonDealsCount = 0;
    let wonRevenue = 0;
    let lostDealsCount = 0;

    for (const deal of empDeals) {
      if (deal.closureStatus === 'Open') {
        openDealsCount += 1;
        openPipelineValue += deal.dealValue;
      } else if (deal.closureStatus === 'Won') {
        wonDealsCount += 1;
        wonRevenue += deal.dealValue;
      } else if (deal.closureStatus === 'Lost') {
        lostDealsCount += 1;
      }
    }

    const closedCount = wonDealsCount + lostDealsCount;
    const winRatePct =
      closedCount > 0
        ? Math.round((wonDealsCount / closedCount) * 1000) / 10
        : 0;

    const empTasks = activeTasks.filter((t) => t.assignedEmployeeId === emp.id);
    const tasksCompleted = empTasks.filter(
      (t) => t.status === 'Completed'
    ).length;
    const tasksOverdue = empTasks.filter((t) =>
      isTaskOverdue(t.dueAt, t.status, nowMs)
    ).length;

    const interactionsLogged = interactions.filter(
      (i) => i.performedBy === emp.id
    ).length;

    return {
      employeeId: emp.id,
      fullName: emp.fullName,
      designation: emp.designation ?? '—',
      department: emp.department ?? '—',
      leadsHandled,
      openDealsCount,
      openPipelineValue,
      wonDealsCount,
      wonRevenue,
      lostDealsCount,
      winRatePct,
      tasksCompleted,
      tasksOverdue,
      interactionsLogged,
    };
  });

  return rows.sort(
    (a, b) =>
      b.wonRevenue - a.wonRevenue ||
      b.openPipelineValue - a.openPipelineValue ||
      b.leadsHandled - a.leadsHandled
  );
}

/**
 * Aggregates Lost deals by `lostReason` with count and total lost value.
 */
export function buildLostReasonData(deals: Deal[]): LostReasonPoint[] {
  const byReason = new Map<string, LostReasonPoint>();

  for (const deal of deals) {
    if (deal.isArchived || deal.closureStatus !== 'Lost') continue;
    const reason = deal.lostReason?.trim() || 'Unspecified';
    const existing = byReason.get(reason) ?? {
      reason,
      count: 0,
      lostValue: 0,
    };
    existing.count += 1;
    existing.lostValue += deal.dealValue;
    byReason.set(reason, existing);
  }

  return Array.from(byReason.values()).sort(
    (a, b) => b.lostValue - a.lostValue || b.count - a.count
  );
}

const INTERACTION_CHANNELS: CustomerInteraction['channel'][] = [
  'Call',
  'Email',
  'Meeting',
  'WhatsApp',
  'Note',
];

const TASK_HEALTH_STATUSES: TaskHealthPoint['status'][] = [
  'Overdue',
  'Pending',
  'In Progress',
  'Completed',
  'Cancelled',
];

/**
 * Summarizes activity channel mix and deterministic task health distribution.
 */
export function buildHygieneData(
  interactions: CustomerInteraction[],
  tasks: TaskItem[],
  nowMs: number | null
): HygieneData {
  const channelCounts = new Map<CustomerInteraction['channel'], number>(
    INTERACTION_CHANNELS.map((c) => [c, 0])
  );
  for (const item of interactions) {
    channelCounts.set(item.channel, (channelCounts.get(item.channel) ?? 0) + 1);
  }

  const taskCounts = new Map<TaskHealthPoint['status'], number>(
    TASK_HEALTH_STATUSES.map((s) => [s, 0])
  );
  for (const task of tasks) {
    if (task.isArchived) continue;
    const bucket: TaskHealthPoint['status'] = isTaskOverdue(
      task.dueAt,
      task.status,
      nowMs
    )
      ? 'Overdue'
      : task.status;
    taskCounts.set(bucket, (taskCounts.get(bucket) ?? 0) + 1);
  }

  return {
    channels: INTERACTION_CHANNELS.map((channel) => ({
      channel,
      count: channelCounts.get(channel) ?? 0,
    })),
    taskHealth: TASK_HEALTH_STATUSES.map((status) => ({
      status,
      count: taskCounts.get(status) ?? 0,
    })),
  };
}

function escapeCsvCell(value: string | number): string {
  const raw = String(value);
  const str = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsvLines(headers: string[], rows: (string | number)[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}

/**
 * Generates an RFC-4180 CSV string for the active Reports tab.
 */
export function buildReportCsv(
  tab: ReportTabKey,
  data: ReportCsvData,
  currencyCode: string
): string {
  const currency = currencyCode || 'INR';
  const sections: string[] = [];

  if (tab === 'revenue') {
    if (data.stageBreakdown && data.stageBreakdown.length > 0) {
      sections.push(
        toCsvLines(
          [
            'Pipeline Stage',
            'Deal Count',
            `Total Value (${currency})`,
            `Weighted Value (${currency})`,
          ],
          data.stageBreakdown.map((row) => [
            row.stageName,
            row.dealCount,
            row.totalValue,
            row.weightedValue,
          ])
        )
      );
    }
    if (data.revenueTrend && data.revenueTrend.length > 0) {
      sections.push(
        toCsvLines(
          [
            'Month Key',
            'Month',
            `Won Value (${currency})`,
            `Open Value (${currency})`,
          ],
          data.revenueTrend.map((row) => [
            row.monthKey,
            row.label,
            row.wonValue,
            row.openValue,
          ])
        )
      );
    }
    return sections.join('\r\n\r\n');
  }

  if (tab === 'funnel') {
    if (data.leadFunnel && data.leadFunnel.length > 0) {
      sections.push(
        toCsvLines(
          ['Funnel Stage', 'Lead Count', 'Share (%)'],
          data.leadFunnel.map((row) => [row.stage, row.count, row.pctOfTotal])
        )
      );
    }
    if (data.leadSources && data.leadSources.length > 0) {
      sections.push(
        toCsvLines(
          [
            'Lead Source',
            'Total Leads',
            'Qualified Leads',
            'Converted Leads',
            'Conversion (%)',
            `Won Revenue (${currency})`,
          ],
          data.leadSources.map((row) => [
            row.source,
            row.totalLeads,
            row.qualifiedCount,
            row.convertedCount,
            row.conversionPct,
            row.wonRevenue,
          ])
        )
      );
    }
    if (data.lostReasons && data.lostReasons.length > 0) {
      sections.push(
        toCsvLines(
          ['Lost Reason', 'Deal Count', `Lost Value (${currency})`],
          data.lostReasons.map((row) => [
            row.reason,
            row.count,
            row.lostValue,
          ])
        )
      );
    }
    return sections.join('\r\n\r\n');
  }

  if (tab === 'employees') {
    const rows = data.leaderboard ?? [];
    return toCsvLines(
      [
        'Employee',
        'Designation',
        'Department',
        'Leads Handled',
        'Open Deals',
        `Open Pipeline (${currency})`,
        'Won Deals',
        `Won Revenue (${currency})`,
        'Lost Deals',
        'Win Rate (%)',
        'Tasks Completed',
        'Tasks Overdue',
        'Interactions Logged',
      ],
      rows.map((row) => [
        row.fullName,
        row.designation,
        row.department,
        row.leadsHandled,
        row.openDealsCount,
        row.openPipelineValue,
        row.wonDealsCount,
        row.wonRevenue,
        row.lostDealsCount,
        row.winRatePct,
        row.tasksCompleted,
        row.tasksOverdue,
        row.interactionsLogged,
      ])
    );
  }

  // 'hygiene'
  if (data.hygiene) {
    if (data.hygiene.channels.length > 0) {
      sections.push(
        toCsvLines(
          ['Interaction Channel', 'Count'],
          data.hygiene.channels.map((row) => [row.channel, row.count])
        )
      );
    }
    if (data.hygiene.taskHealth.length > 0) {
      sections.push(
        toCsvLines(
          ['Task Health Status', 'Count'],
          data.hygiene.taskHealth.map((row) => [row.status, row.count])
        )
      );
    }
  }
  return sections.join('\r\n\r\n');
}
