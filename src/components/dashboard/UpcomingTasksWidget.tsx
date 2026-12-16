'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Circle,
  Clock,
  ArrowRight,
  AlertTriangle,
} from 'lucide-react';
import { Employee, TaskItem } from '@/types/crm';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { formatDateTime, isTaskOverdue } from '@/lib/formatters';

interface UpcomingTasksWidgetProps {
  tasks: TaskItem[];
  employees: Employee[];
  timeZone: string;
  onToggleTaskStatus: (taskId: string) => void;
}

export function UpcomingTasksWidget({
  tasks,
  employees,
  timeZone,
  onToggleTaskStatus,
}: UpcomingTasksWidgetProps) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);
  const getAssigneeName = (employeeId: string) =>
    employees.find((e) => e.id === employeeId)?.fullName ?? employeeId;

  const sortedTasks = [...tasks]
    .sort((a, b) => {
      const aDone = a.status === 'Completed' || a.status === 'Cancelled';
      const bDone = b.status === 'Completed' || b.status === 'Cancelled';
      if (aDone !== bDone) return aDone ? 1 : -1;
      return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
    })
    .slice(0, 6);

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Upcoming &amp; Overdue Tasks
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Click the check icon to toggle completion status
          </p>
        </div>
        <Link
          href="/tasks"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
        >
          View All
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {sortedTasks.length === 0 ? (
        <p className="px-5 py-8 text-center text-xs text-[var(--text-secondary)]">
          No tasks match the current scope and filters.
        </p>
      ) : (
        <div className="divide-y divide-[var(--border)]">
          {sortedTasks.map((task) => {
            const isCompleted = task.status === 'Completed';
            const overdue = isTaskOverdue(task.dueAt, task.status, now);

            return (
              <div
                key={task.id}
                className="flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--surface-subtle)]"
              >
                <button
                  type="button"
                  onClick={() => onToggleTaskStatus(task.id)}
                  aria-label={`Toggle ${task.taskTitle}`}
                  className="mt-0.5 inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center text-[var(--text-muted)] hover:text-[var(--accent)] sm:min-h-0 sm:min-w-0 cursor-pointer"
                >
                  {isCompleted ? (
                    <CheckCircle2 className="h-4 w-4 text-[var(--status-won)]" />
                  ) : (
                    <Circle className="h-4 w-4" />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p
                      className={`truncate text-xs font-semibold ${isCompleted
                        ? 'text-[var(--text-muted)] line-through'
                        : 'text-[var(--text-primary)]'
                        }`}
                    >
                      {task.taskTitle}
                    </p>
                    <div className="flex items-center gap-1.5">
                      {overdue && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--status-lost)]/25 bg-[var(--status-lost)]/10 px-2 py-0.5 text-[10px] font-semibold text-[var(--status-lost)]">
                          <AlertTriangle className="h-2.5 w-2.5" />
                          Overdue
                        </span>
                      )}
                      <StatusBadge status={task.priority} />
                    </div>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {formatDateTime(task.dueAt, timeZone)}
                    </span>
                    <span>·</span>
                    <span>Assignee: {getAssigneeName(task.assignedEmployeeId)}</span>
                    <span>·</span>
                    <StatusBadge status={task.status} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
