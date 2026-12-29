'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  CalendarTaskItemDto,
  tasksApi,
  TasksCalendarResponse,
} from '@/lib/api/tasks';
import { ApiError } from '@/lib/api/client';
import { TaskItem } from '@/types/crm';
import {
  dateTimeLocalInTimeZoneToIso,
  formatDateTime,
} from '@/lib/formatters';
import { Button, StatusDot, getInitials } from '@/components/ui';

export type CalendarMode = 'month' | 'week' | 'day';

const WEEKDAYS_MON = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function getTodayYmdInTimeZone(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function addDaysYmd(ymd: string, delta: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function getMondayStartYmd(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function getMonthGridRange(anchorYmd: string): {
  from: string;
  to: string;
  monthPrefix: string;
  dates: string[];
} {
  const monthPrefix = anchorYmd.slice(0, 7);
  const firstOfMonth = `${monthPrefix}-01`;
  const start = getMondayStartYmd(firstOfMonth);
  const dates: string[] = [];
  for (let i = 0; i < 42; i++) {
    dates.push(addDaysYmd(start, i));
  }
  return {
    from: dates[0],
    to: dates[41],
    monthPrefix,
    dates,
  };
}

function getWeekDates(anchorYmd: string): string[] {
  const start = getMondayStartYmd(anchorYmd);
  return Array.from({ length: 7 }, (_, i) => addDaysYmd(start, i));
}

function formatTimeShort(iso: string, timeZone: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

function formatCalendarTitle(mode: CalendarMode, anchorYmd: string): string {
  const d = new Date(`${anchorYmd}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return anchorYmd;
  if (mode === 'month') {
    return new Intl.DateTimeFormat('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(d);
  }
  if (mode === 'day') {
    return new Intl.DateTimeFormat('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(d);
  }
  const dates = getWeekDates(anchorYmd);
  const s = new Date(`${dates[0]}T00:00:00Z`);
  const e = new Date(`${dates[6]}T00:00:00Z`);
  const sLabel = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(s);
  const eLabel = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(e);
  return `${sLabel} – ${eLabel}`;
}

function formatDayAria(ymd: string, count: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  const dateLabel = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
  return `${dateLabel}, ${count} ${count === 1 ? 'task' : 'tasks'}`;
}

function getChipStyle(item: CalendarTaskItemDto): string {
  const isDone = item.status === 'Completed' || item.status === 'Cancelled';
  if (isDone) {
    return 'bg-[var(--surface-subtle)] text-[var(--text-muted)] line-through border-[var(--border)]';
  }
  if (item.isOverdue) {
    return 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100';
  }
  if (item.taskType === 'FollowUp') {
    return 'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100';
  }
  return 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100';
}

function getPriorityDotColor(priority: TaskItem['priority']): string {
  if (priority === 'Urgent') return 'bg-rose-500';
  if (priority === 'High') return 'bg-amber-500';
  if (priority === 'Normal') return 'bg-sky-500';
  return 'bg-slate-400';
}

export interface TaskCalendarProps {
  timeZone: string;
  mode: CalendarMode;
  anchorDate: string; // YYYY-MM-DD
  statusFilter: string;
  priorityFilter: string;
  typeFilter: string;
  ownerFilter: string;
  canCreate: boolean;
  canEdit: boolean;
  reloadTick: number;
  onModeChange: (next: CalendarMode) => void;
  onAnchorChange: (next: string) => void;
  onStatusChange: (next: string) => void;
  onCreateAtDate: (isoDueAt: string) => void;
  onSelectTask: (taskId: string) => void;
  onToggleComplete: (item: CalendarTaskItemDto) => Promise<void>;
}

export function TaskCalendar({
  timeZone,
  mode,
  anchorDate,
  statusFilter,
  priorityFilter,
  typeFilter,
  ownerFilter,
  canCreate,
  canEdit,
  reloadTick,
  onModeChange,
  onAnchorChange,
  onStatusChange,
  onCreateAtDate,
  onSelectTask,
  onToggleComplete,
}: TaskCalendarProps) {
  const todayYmd = useMemo(() => getTodayYmdInTimeZone(timeZone), [timeZone]);
  const [data, setData] = useState<TasksCalendarResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [localReload, setLocalReload] = useState(0);

  const range = useMemo(() => {
    if (mode === 'month') {
      const m = getMonthGridRange(anchorDate);
      return { from: m.from, to: m.to, dates: m.dates, monthPrefix: m.monthPrefix };
    }
    if (mode === 'week') {
      const dates = getWeekDates(anchorDate);
      return { from: dates[0], to: dates[6], dates, monthPrefix: anchorDate.slice(0, 7) };
    }
    return { from: anchorDate, to: anchorDate, dates: [anchorDate], monthPrefix: anchorDate.slice(0, 7) };
  }, [mode, anchorDate]);

  useEffect(() => {
    const controller = new AbortController();
    tasksApi
      .getCalendar(
        {
          from: range.from,
          to: range.to,
          status: (statusFilter || undefined) as TaskItem['status'] | undefined,
          priority: (priorityFilter || undefined) as TaskItem['priority'] | undefined,
          taskType: (typeFilter || undefined) as TaskItem['taskType'] | undefined,
          assignedEmployeeId: ownerFilter || undefined,
        },
        controller.signal
      )
      .then((res) => {
        if (controller.signal.aborted) return;
        setData(res);
        setError(null);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof ApiError ? err.message : 'Failed to load calendar tasks.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [
    range.from,
    range.to,
    statusFilter,
    priorityFilter,
    typeFilter,
    ownerFilter,
    reloadTick,
    localReload,
  ]);

  useEffect(() => {
    if (!selectedDay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedDay(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selectedDay]);

  const navigate = useCallback(
    (dir: -1 | 1) => {
      setIsLoading(true);
      if (mode === 'month') {
        const d = new Date(`${anchorDate.slice(0, 7)}-01T00:00:00Z`);
        d.setUTCMonth(d.getUTCMonth() + dir);
        onAnchorChange(d.toISOString().slice(0, 10));
      } else if (mode === 'week') {
        onAnchorChange(addDaysYmd(anchorDate, dir * 7));
      } else {
        onAnchorChange(addDaysYmd(anchorDate, dir));
      }
    },
    [mode, anchorDate, onAnchorChange]
  );

  const openNewAt = useCallback(
    (ymd: string) => {
      if (!canCreate) return;
      const iso = dateTimeLocalInTimeZoneToIso(`${ymd}T10:00`, timeZone);
      onCreateAtDate(iso ?? `${ymd}T10:00:00.000Z`);
    },
    [canCreate, timeZone, onCreateAtDate]
  );

  const totalTasksInPeriod = useMemo(() => {
    if (!data) return 0;
    return Object.values(data.days).reduce((sum, d) => sum + d.total, 0);
  }, [data]);

  const selectedDayData = selectedDay ? data?.days[selectedDay] : undefined;

  return (
    <div className="space-y-3">
      {/* Calendar Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous period"
            onClick={() => navigate(-1)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next period"
            onClick={() => navigate(1)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setIsLoading(true);
              onAnchorChange(todayYmd);
            }}
          >
            Today
          </Button>
          <h2 className="ml-2 text-[14px] font-semibold tasks-cal-title">
            {formatCalendarTitle(mode, anchorDate)}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            id="cal-status-filter"
            name="calendarStatus"
            aria-label="Filter calendar by status"
            value={statusFilter}
            onChange={(e) => {
              setIsLoading(true);
              onStatusChange(e.target.value);
            }}
            className="h-8 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px] font-medium tasks-cal-title focus:border-[var(--accent-text)] focus:outline-none"
          >
            <option value="">All statuses</option>
            <option value="Pending">Pending</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          <div className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-[12px]">
            {(['month', 'week', 'day'] as CalendarMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setIsLoading(true);
                  onModeChange(m);
                }}
                className={`rounded px-2.5 py-1 font-medium capitalize cursor-pointer ${
                  mode === m
                    ? 'bg-[var(--surface)] text-[var(--accent)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Subtle loading bar when switching months */}
      {isLoading && data && (
        <div className="h-0.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
          <div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--accent)]" />
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-xs text-[var(--status-lost)]"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => {
              setIsLoading(true);
              setLocalReload((t) => t + 1);
            }}
          >
            Retry
          </Button>
        </div>
      )}

      {/* First-load skeleton */}
      {isLoading && !data ? (
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)]">
          {Array.from({ length: 14 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse bg-[var(--surface)]"
            />
          ))}
        </div>
      ) : mode === 'month' ? (
        <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="grid grid-cols-7 border-b border-[var(--border)] bg-[var(--surface-subtle)]/70">
            {WEEKDAYS_MON.map((day) => (
              <div
                key={day}
                className="px-2 py-2 text-center tasks-cal-weekday"
              >
                {day}
              </div>
            ))}
          </div>

          <div
            role="grid"
            aria-label={formatCalendarTitle(mode, anchorDate)}
            className="grid grid-cols-7 gap-px bg-[var(--border)]"
          >
            {range.dates.map((ymd) => {
              const isCurrentMonth = ymd.startsWith(range.monthPrefix);
              const isToday = ymd === todayYmd;
              const dayBucket = data?.days[ymd];
              const items = dayBucket?.items ?? [];
              const total = dayBucket?.total ?? 0;
              const visible = items.slice(0, 3);
              const overflow = Math.max(0, total - visible.length);
              const dayNum = Number(ymd.slice(8, 10));

              return (
                <div
                  key={ymd}
                  role="gridcell"
                  aria-label={formatDayAria(ymd, total)}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && total > 0) setSelectedDay(ymd);
                  }}
                  onClick={() => {
                    if (window.innerWidth < 640 && total > 0) {
                      setSelectedDay(ymd);
                    }
                  }}
                  className={`group flex min-h-[76px] sm:min-h-[112px] flex-col p-1.5 transition-colors ${
                    isCurrentMonth
                      ? 'bg-[var(--surface)]'
                      : 'bg-[var(--surface-subtle)]/50 text-[var(--text-muted)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-full px-1 text-[11px] font-semibold tabular-nums ${
                        isToday
                          ? 'bg-[var(--accent)] text-[#06210F] ring-2 ring-[var(--accent-text)]/40'
                          : isCurrentMonth
                          ? 'tasks-cal-day'
                          : 'tasks-cal-day-muted'
                      }`}
                    >
                      {dayNum}
                    </span>
                    {canCreate && (
                      <button
                        type="button"
                        aria-label={`New task on ${ymd}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openNewAt(ymd);
                        }}
                        className="hidden h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--accent)] group-hover:inline-flex cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Mobile dots */}
                  {total > 0 && (
                    <div className="mt-1.5 flex items-center gap-1 sm:hidden">
                      {items.slice(0, 3).map((t) => (
                        <span
                          key={t.id}
                          className={`h-1.5 w-1.5 rounded-full ${
                            t.isOverdue
                              ? 'bg-rose-500'
                              : getPriorityDotColor(t.priority)
                          }`}
                        />
                      ))}
                      {total > 3 && (
                        <span className="text-[9px] text-[var(--text-muted)]">
                          +{total - 3}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Desktop chips */}
                  <div className="mt-1 hidden flex-col gap-1 sm:flex">
                    {visible.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        title={`${item.title}${item.relatedLabel ? ` · ${item.relatedLabel}` : ''}${item.assignee ? ` · ${item.assignee.fullName}` : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (canEdit) onSelectTask(item.id);
                          else setSelectedDay(ymd);
                        }}
                        className={`flex w-full items-center gap-1 rounded border px-1.5 py-0.5 text-left text-[11px] leading-tight cursor-pointer ${getChipStyle(item)}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${getPriorityDotColor(item.priority)}`}
                        />
                        <span className="shrink-0 tabular-nums opacity-80">
                          {formatTimeShort(item.dueAt, timeZone)}
                        </span>
                        <span className="min-w-0 flex-1 truncate font-medium">
                          {item.title}
                        </span>
                      </button>
                    ))}
                    {overflow > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedDay(ymd);
                        }}
                        className="text-left text-[11px] font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                      >
                        +{overflow} more
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : mode === 'week' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
          {range.dates.map((ymd) => {
            const isToday = ymd === todayYmd;
            const bucket = data?.days[ymd];
            const items = bucket?.items ?? [];
            const d = new Date(`${ymd}T00:00:00Z`);
            const heading = new Intl.DateTimeFormat('en-GB', {
              weekday: 'short',
              day: 'numeric',
              timeZone: 'UTC',
            }).format(d);

            return (
              <div
                key={ymd}
                className="flex min-h-[160px] flex-col rounded-xl border border-[var(--border)] bg-[var(--surface)]"
              >
                <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2">
                  <span
                    className={`text-[12px] font-semibold ${
                      isToday
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {heading}
                  </span>
                  {canCreate && (
                    <button
                      type="button"
                      aria-label={`New task on ${ymd}`}
                      onClick={() => openNewAt(ymd)}
                      className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-1.5 p-2">
                  {items.length === 0 ? (
                    <span className="text-[11px] text-[var(--text-muted)]">
                      No tasks
                    </span>
                  ) : (
                    items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (canEdit) onSelectTask(item.id);
                        }}
                        className={`flex flex-col gap-0.5 rounded border px-2 py-1.5 text-left text-[11px] cursor-pointer ${getChipStyle(item)}`}
                      >
                        <div className="flex items-center gap-1">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${getPriorityDotColor(item.priority)}`}
                          />
                          <span className="truncate font-semibold">
                            {item.title}
                          </span>
                        </div>
                        <span className="tabular-nums opacity-80">
                          {formatTimeShort(item.dueAt, timeZone)}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Day Agenda View */
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
            <span className="text-sm font-semibold text-[var(--text-primary)]">
              {formatCalendarTitle('day', anchorDate)}
            </span>
            {canCreate && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => openNewAt(anchorDate)}
              >
                Add task
              </Button>
            )}
          </div>
          {(() => {
            const items = data?.days[anchorDate]?.items ?? [];
            if (items.length === 0) {
              return (
                <p className="px-4 py-10 text-center text-xs text-[var(--text-muted)]">
                  No tasks scheduled for this day.
                </p>
              );
            }
            return (
              <div className="divide-y divide-[var(--border)]">
                {items.map((item) => {
                  const isDone =
                    item.status === 'Completed' || item.status === 'Cancelled';
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--surface-subtle)]/50"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <button
                          type="button"
                          aria-label={
                            isDone
                              ? `Reopen ${item.title}`
                              : `Complete ${item.title}`
                          }
                          onClick={() => void onToggleComplete(item)}
                          className="shrink-0 text-[var(--text-muted)] hover:text-[var(--status-won)] cursor-pointer"
                        >
                          {isDone ? (
                            <CheckCircle2 className="h-4 w-4 text-[var(--status-won)]" />
                          ) : (
                            <Circle className="h-4 w-4" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => {
                              if (canEdit) onSelectTask(item.id);
                            }}
                            className={`truncate text-left text-[13px] font-semibold cursor-pointer ${
                              isDone
                                ? 'line-through text-[var(--text-muted)]'
                                : 'text-[var(--text-primary)] hover:text-[var(--accent)]'
                            }`}
                          >
                            {item.title}
                          </button>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                            <span
                              className={`inline-flex items-center gap-1 tabular-nums ${
                                item.isOverdue
                                  ? 'font-semibold text-rose-600'
                                  : ''
                              }`}
                            >
                              <Clock className="h-3 w-3" />
                              {formatDateTime(item.dueAt, timeZone)}
                            </span>
                            {item.relatedLabel && (
                              <span>· {item.relatedLabel}</span>
                            )}
                            {item.assignee && (
                              <span className="inline-flex items-center gap-1">
                                ·{' '}
                                <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent-subtle)] text-[9px] font-semibold text-[var(--accent)]">
                                  {getInitials(item.assignee.fullName)}
                                </span>
                                {item.assignee.fullName}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <StatusDot
                        status={
                          item.status === 'InProgress'
                            ? 'In Progress'
                            : item.status
                        }
                      />
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {!isLoading && data && totalTasksInPeriod === 0 && (
        <p className="text-center text-xs text-[var(--text-muted)]">
          No tasks scheduled for this period.
        </p>
      )}

      {/* Day Popover / Mobile Bottom Sheet */}
      {selectedDay && selectedDayData && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4"
          onClick={() => setSelectedDay(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Tasks on ${selectedDay}`}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xl sm:rounded-xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {formatCalendarTitle('day', selectedDay)}
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {selectedDayData.total}{' '}
                  {selectedDayData.total === 1 ? 'task' : 'tasks'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setSelectedDay(null)}
                className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[60vh] divide-y divide-[var(--border)] overflow-y-auto">
              {selectedDayData.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedDay(null);
                    if (canEdit) onSelectTask(item.id);
                  }}
                  className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-[var(--surface-subtle)]/60 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {formatTimeShort(item.dueAt, timeZone)}
                      {item.assignee ? ` · ${item.assignee.fullName}` : ''}
                    </p>
                  </div>
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      item.isOverdue
                        ? 'bg-rose-500'
                        : getPriorityDotColor(item.priority)
                    }`}
                  />
                </button>
              ))}
            </div>
            {selectedDayData.total > selectedDayData.items.length && (
              <p className="border-t border-[var(--border)] px-4 py-2 text-center text-[11px] text-[var(--text-muted)]">
                Showing first {selectedDayData.items.length} of{' '}
                {selectedDayData.total} tasks.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
