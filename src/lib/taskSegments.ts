export type TaskSegmentKey =
  | 'all'
  | 'today'
  | 'upcoming'
  | 'overdue'
  | 'completed'
  | 'my'
  | 'assignedToMe';

export type BackendTaskStatusKey =
  | 'Pending'
  | 'InProgress'
  | 'Completed'
  | 'Cancelled';

export interface TaskSegmentDefinition {
  key: TaskSegmentKey;
  label: string;
  allowedStatuses: readonly BackendTaskStatusKey[];
  /** Human-readable status labels aligned with allowedStatuses */
  description: string;
}

export const ALL_TASK_STATUSES: readonly BackendTaskStatusKey[] = [
  'Pending',
  'InProgress',
  'Completed',
  'Cancelled',
];

export const OPEN_TASK_STATUSES: readonly BackendTaskStatusKey[] = [
  'Pending',
  'InProgress',
];

export const CLOSED_TASK_STATUSES: readonly BackendTaskStatusKey[] = [
  'Completed',
  'Cancelled',
];

export const TASK_SEGMENT_LIST: readonly TaskSegmentDefinition[] = [
  {
    key: 'all',
    label: 'All',
    allowedStatuses: ALL_TASK_STATUSES,
    description: 'Every non-archived task in your Tasks scope',
  },
  {
    key: 'today',
    label: 'Today',
    allowedStatuses: OPEN_TASK_STATUSES,
    description: 'Open tasks due between now and end of today',
  },
  {
    key: 'upcoming',
    label: 'Upcoming',
    allowedStatuses: OPEN_TASK_STATUSES,
    description: 'Open tasks due tomorrow or later',
  },
  {
    key: 'overdue',
    label: 'Overdue',
    allowedStatuses: OPEN_TASK_STATUSES,
    description: 'Open tasks whose due time has passed',
  },
  {
    key: 'completed',
    label: 'Completed & Closed',
    allowedStatuses: CLOSED_TASK_STATUSES,
    description: 'Completed or cancelled tasks',
  },
  {
    key: 'my',
    label: 'My Tasks',
    allowedStatuses: ALL_TASK_STATUSES,
    description: 'Tasks assigned to you (any creator)',
  },
  {
    key: 'assignedToMe',
    label: 'Assigned to Me',
    allowedStatuses: ALL_TASK_STATUSES,
    description: 'Tasks assigned to you by someone else',
  },
];

export const TASK_SEGMENTS: Record<TaskSegmentKey, TaskSegmentDefinition> =
  TASK_SEGMENT_LIST.reduce<Record<TaskSegmentKey, TaskSegmentDefinition>>(
    (acc, def) => {
      acc[def.key] = def;
      return acc;
    },
    {} as Record<TaskSegmentKey, TaskSegmentDefinition>
  );

export const VALID_TASK_SEGMENT_KEYS: readonly TaskSegmentKey[] =
  TASK_SEGMENT_LIST.map((s) => s.key);

export function isValidTaskSegment(value: string): value is TaskSegmentKey {
  return VALID_TASK_SEGMENT_KEYS.includes(value as TaskSegmentKey);
}

export function isStatusAllowedForSegment(
  segment: TaskSegmentKey,
  status: BackendTaskStatusKey
): boolean {
  return TASK_SEGMENTS[segment].allowedStatuses.includes(status);
}

export function formatBackendTaskStatusLabel(
  status: BackendTaskStatusKey
): string {
  if (status === 'InProgress') return 'In Progress';
  return status;
}

export function getStartOfTomorrowInTimeZone(
  timeZone: string,
  now = new Date()
): Date {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  const wallTomorrowUtc = Date.UTC(map.year, map.month - 1, map.day + 1, 0, 0, 0, 0);

  const getOffsetMs = (date: Date): number => {
    const dp = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const dm: Record<string, number> = {};
    for (const p of dp) {
      if (p.type !== 'literal') dm[p.type] = Number(p.value);
    }
    const asUtc = Date.UTC(
      dm.year,
      dm.month - 1,
      dm.day,
      dm.hour === 24 ? 0 : dm.hour,
      dm.minute,
      dm.second,
      0
    );
    return asUtc - Math.floor(date.getTime() / 1000) * 1000;
  };

  const offset1 = getOffsetMs(new Date(wallTomorrowUtc));
  const candidate = new Date(wallTomorrowUtc - offset1);
  const offset2 = getOffsetMs(candidate);
  return new Date(wallTomorrowUtc - offset2);
}
