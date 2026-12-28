import { TaskItem } from '@/types/crm';
import { isTaskOverdue } from '@/lib/formatters';
import { ResolvedRelatedEntityDto } from '@/lib/api/tasks';

export type TaskUrgencyBucket =
  | 'Overdue'
  | 'Due Today'
  | 'Upcoming'
  | 'Completed';

/**
 * Checks whether an ISO timestamp falls in the remaining part of today
 * (`dueAt >= nowMs` and same calendar day in `timeZone`), keeping Overdue and
 * Due Today mutually exclusive. Returns `false` when `nowMs` is null.
 */
export function isDueToday(
  dueAt: string,
  nowMs?: number | null,
  timeZone: string = 'UTC'
): boolean {
  if (nowMs == null) return false;
  const due = new Date(dueAt);
  if (Number.isNaN(due.getTime())) return false;
  if (due.getTime() < nowMs) return false;
  const now = new Date(nowMs);

  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return fmt.format(due) === fmt.format(now);
  } catch {
    return (
      due.getFullYear() === now.getFullYear() &&
      due.getMonth() === now.getMonth() &&
      due.getDate() === now.getDate()
    );
  }
}

/**
 * Classifies a task into its Focus Board urgency bucket.
 */
export function getTaskUrgencyBucket(
  task: TaskItem,
  nowMs?: number | null,
  timeZone: string = 'UTC'
): TaskUrgencyBucket {
  if (task.status === 'Completed' || task.status === 'Cancelled') {
    return 'Completed';
  }
  if (isTaskOverdue(task.dueAt, task.status, nowMs)) {
    return 'Overdue';
  }
  if (isDueToday(task.dueAt, nowMs, timeZone)) {
    return 'Due Today';
  }
  return 'Upcoming';
}

/**
 * Resolves a clickable CRM route and display label from the API's resolved
 * `relatedEntity { type, id, label }` object (no Redux/mock lookups).
 */
export function getRelatedEntityInfo(
  relatedEntity?: ResolvedRelatedEntityDto | null
): { href: string | null; label: string } {
  if (!relatedEntity || !relatedEntity.type || !relatedEntity.id) {
    return { href: null, label: 'Standalone' };
  }

  const { type, id, label } = relatedEntity;
  const display = label ? `${type}: ${label}` : `${type}: ${id}`;

  if (type === 'Lead') {
    return { href: `/leads/${id}`, label: display };
  }
  if (type === 'Company') {
    return { href: `/customers/${id}`, label: display };
  }
  if (type === 'Contact') {
    return { href: '/customers', label: display };
  }
  if (type === 'Deal') {
    return { href: `/deals/${id}`, label: display };
  }

  return { href: null, label: display };
}
