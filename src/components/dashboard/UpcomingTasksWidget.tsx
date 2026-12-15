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
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Upcoming & Overdue Tasks
          </h2>
          <p className="text-xs text-slate-500">
            Click the check icon to toggle completion status
          </p>
        </div>
        <Link
          href="/tasks"
          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
        >
          View All
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {sortedTasks.length === 0 ? (
        <p className="px-5 py-8 text-center text-xs text-slate-500">
          No tasks match the current scope and filters.
        </p>
      ) : (
        <div className="divide-y divide-slate-100">
          {sortedTasks.map((task) => {
            const isCompleted = task.status === 'Completed';
            const overdue = isTaskOverdue(task.dueAt, task.status, now);

            return (
              <div
                key={task.id}
                className="flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/70"
              >
                <button
                  type="button"
                  onClick={() => onToggleTaskStatus(task.id)}
                  aria-label={`Toggle ${task.taskTitle}`}
                  className="mt-0.5 shrink-0 text-slate-400 hover:text-indigo-600"
                >
                  {isCompleted ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Circle className="h-4 w-4" />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p
                      className={`truncate text-xs font-semibold ${isCompleted
                        ? 'text-slate-400 line-through'
                        : 'text-slate-900'
                        }`}
                    >
                      {task.taskTitle}
                    </p>
                    <div className="flex items-center gap-1.5">
                      {overdue && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">
                          <AlertTriangle className="h-2.5 w-2.5" />
                          Overdue
                        </span>
                      )}
                      <StatusBadge status={task.priority} />
                    </div>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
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
