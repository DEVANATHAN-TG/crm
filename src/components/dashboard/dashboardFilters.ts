import { Employee, VisibilityScope } from '@/types/crm';

export type DateRangePreset = 'today' | '7d' | '30d' | 'quarter' | 'all' | 'custom';

export interface CustomDateRange {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

export const DATE_RANGE_OPTIONS: {
  value: Exclude<DateRangePreset, 'custom'>;
  label: string;
}[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: 'quarter', label: 'This Quarter' },
  { value: 'all', label: 'All Time' },
];

function parseLocalDateInput(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, month, day);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Checks whether an ISO timestamp falls within the selected date range preset or custom date range.
 * Pass `nowMs` from client mount state to avoid evaluating current time during prerender.
 */
export function matchesDateRange(
  isoString: string | undefined,
  preset: DateRangePreset,
  nowMs?: number | null,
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

  if (!isoString || nowMs == null) return true;

  const target = new Date(isoString);
  if (Number.isNaN(target.getTime())) return false;

  const now = new Date(nowMs);
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );

  if (preset === 'today') {
    const endOfToday = new Date(startOfToday);
    endOfToday.setDate(endOfToday.getDate() + 1);
    return target >= startOfToday && target < endOfToday;
  }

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

  // 'quarter'
  const quarterStartMonth = Math.floor(now.getMonth() / 3) * 3;
  const quarterStart = new Date(now.getFullYear(), quarterStartMonth, 1);
  return target >= quarterStart;
}

/**
 * Evaluates whether a record is visible under the user's selected VisibilityScope
 * (which is already bounded by their Dashboard permission maxAllowedScope).
 */
export function matchesSelectedScope(
  scope: VisibilityScope,
  currentUserId: string,
  directReportIds: string[],
  subordinateIds: string[],
  ownerId?: string,
  assignedToId?: string
): boolean {
  if (scope === 'AllWorkspaceRecords') return true;
  if (scope === 'OwnRecords') {
    return ownerId === currentUserId;
  }
  if (scope === 'AssignedRecords') {
    return ownerId === currentUserId || assignedToId === currentUserId;
  }
  if (scope === 'DirectReports') {
    return (
      ownerId === currentUserId ||
      assignedToId === currentUserId ||
      (ownerId ? directReportIds.includes(ownerId) : false) ||
      (assignedToId ? directReportIds.includes(assignedToId) : false)
    );
  }
  if (scope === 'SubordinateHierarchy') {
    return (
      ownerId === currentUserId ||
      assignedToId === currentUserId ||
      (ownerId ? subordinateIds.includes(ownerId) : false) ||
      (assignedToId ? subordinateIds.includes(assignedToId) : false)
    );
  }
  return false;
}

/**
 * Returns the list of non-archived employees visible under the active scope.
 */
export function getScopeVisibleEmployees(
  employees: Employee[],
  scope: VisibilityScope,
  currentUserId: string,
  directReportIds: string[],
  subordinateIds: string[]
): Employee[] {
  const active = employees.filter((e) => !e.isArchived);
  if (scope === 'AllWorkspaceRecords') return active;
  if (scope === 'OwnRecords' || scope === 'AssignedRecords') {
    return active.filter((e) => e.id === currentUserId);
  }
  if (scope === 'DirectReports') {
    const allowed = new Set([currentUserId, ...directReportIds]);
    return active.filter((e) => allowed.has(e.id));
  }
  if (scope === 'SubordinateHierarchy') {
    const allowed = new Set([currentUserId, ...subordinateIds]);
    return active.filter((e) => allowed.has(e.id));
  }
  return active.filter((e) => e.id === currentUserId);
}
