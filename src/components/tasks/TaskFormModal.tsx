'use client';

import React, { useMemo, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { Employee, TaskItem } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import {
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';

interface TaskFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTask?: TaskItem | null;
  assignableEmployees: Employee[];
  onSave: (task: TaskItem) => void;
}

function toLocalInputValue(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
    d.getDate()
  )}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function TaskFormModal({
  isOpen,
  onClose,
  initialTask,
  assignableEmployees,
  onSave,
}: TaskFormModalProps) {
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const leads = useAppSelector((s) => s.crm.leads);
  const companies = useAppSelector((s) => s.crm.companies);
  const contacts = useAppSelector((s) => s.crm.contacts);
  const deals = useAppSelector((s) => s.crm.deals);

  const canAssign = hasAction(permissions, 'Tasks', 'Assign');

  const [taskTitle, setTaskTitle] = useState(initialTask?.taskTitle ?? '');
  const [taskType, setTaskType] = useState<TaskItem['taskType']>(
    initialTask?.taskType ?? 'FollowUp'
  );
  const [description, setDescription] = useState(
    initialTask?.description ?? ''
  );
  const [priority, setPriority] = useState<TaskItem['priority']>(
    initialTask?.priority ?? 'Normal'
  );
  const [status, setStatus] = useState<TaskItem['status']>(
    initialTask?.status ?? 'Pending'
  );
  const [dueLocal, setDueLocal] = useState(
    toLocalInputValue(initialTask?.dueAt) || '2026-12-10T11:00'
  );
  const [remindLocal, setRemindLocal] = useState(
    toLocalInputValue(initialTask?.remindAt)
  );
  const [assignedEmployeeId, setAssignedEmployeeId] = useState(
    initialTask?.assignedEmployeeId ?? currentUser.id
  );
  const [relatedEntityType, setRelatedEntityType] = useState<
    'None' | 'Lead' | 'Company' | 'Contact' | 'Deal'
  >(
    initialTask?.relatedEntityType === 'Lead' ||
      initialTask?.relatedEntityType === 'Company' ||
      initialTask?.relatedEntityType === 'Contact' ||
      initialTask?.relatedEntityType === 'Deal'
      ? initialTask.relatedEntityType
      : 'None'
  );
  const [relatedEntityId, setRelatedEntityId] = useState(
    initialTask?.relatedEntityId ?? ''
  );
  const [entitySearch, setEntitySearch] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const entityOptions = useMemo(() => {
    const q = entitySearch.trim().toLowerCase();
    if (relatedEntityType === 'Lead') {
      return leads
        .filter((l) => !l.isArchived)
        .filter((l) =>
          q
            ? `${l.fullName} ${l.companyName ?? ''}`.toLowerCase().includes(q)
            : true
        )
        .map((l) => ({
          id: l.id,
          label: `${l.fullName} (${l.companyName ?? 'Individual'})`,
        }));
    }
    if (relatedEntityType === 'Company') {
      return companies
        .filter((c) => !c.isArchived)
        .filter((c) => (q ? c.companyName.toLowerCase().includes(q) : true))
        .map((c) => ({ id: c.id, label: c.companyName }));
    }
    if (relatedEntityType === 'Contact') {
      return contacts
        .filter((c) => !c.isArchived)
        .filter((c) =>
          q ? `${c.fullName} ${c.email}`.toLowerCase().includes(q) : true
        )
        .map((c) => ({ id: c.id, label: `${c.fullName} (${c.email})` }));
    }
    if (relatedEntityType === 'Deal') {
      return deals
        .filter((d) => !d.isArchived)
        .filter((d) => (q ? d.dealName.toLowerCase().includes(q) : true))
        .map((d) => ({ id: d.id, label: d.dealName }));
    }
    return [];
  }, [relatedEntityType, entitySearch, leads, companies, contacts, deals]);

  if (!isOpen) return null;

  const isEditing = Boolean(initialTask);
  const resolvedEntityId = entityOptions.some((o) => o.id === relatedEntityId)
    ? relatedEntityId
    : entityOptions[0]?.id ?? '';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) {
      setValidationError('Task title is required.');
      return;
    }

    const dueDate = new Date(dueLocal);
    if (Number.isNaN(dueDate.getTime())) {
      setValidationError('Please provide a valid due date & time.');
      return;
    }

    let remindIso: string | undefined;
    if (remindLocal.trim()) {
      const remindDate = new Date(remindLocal);
      if (Number.isNaN(remindDate.getTime())) {
        setValidationError('Please provide a valid reminder date & time.');
        return;
      }
      if (remindDate.getTime() > dueDate.getTime()) {
        setValidationError('Reminder date & time must be on or before Due Date.');
        return;
      }
      remindIso = remindDate.toISOString();
    }

    const nowIso = new Date().toISOString();
    const dueIso = dueDate.toISOString();

    const saved: TaskItem = {
      id: initialTask?.id ?? `task_${Date.now()}`,
      workspaceId: workspace.id,
      taskTitle: taskTitle.trim(),
      taskType,
      description: description.trim() || undefined,
      relatedEntityType:
        relatedEntityType === 'None' ? undefined : relatedEntityType,
      relatedEntityId:
        relatedEntityType === 'None' ? undefined : resolvedEntityId || undefined,
      assignedEmployeeId: canAssign
        ? assignedEmployeeId || currentUser.id
        : initialTask?.assignedEmployeeId ?? currentUser.id,
      dueAt: dueIso,
      remindAt: remindIso,
      lastReminderSentAt: initialTask?.lastReminderSentAt,
      priority,
      status,
      completedAt:
        status === 'Completed'
          ? initialTask?.completedAt ?? nowIso
          : undefined,
      isArchived: initialTask?.isArchived ?? false,
      createdAt: initialTask?.createdAt ?? nowIso,
    };

    onSave(saved);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isEditing ? 'Edit Task / Follow-Up' : 'Create Task / Follow-Up'}
            </h2>
            <p className="text-xs text-slate-500">
              {workspace.companyName} · Timezone: {workspace.timeZone}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {validationError && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Task Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={taskTitle}
              onChange={(e) => {
                setTaskTitle(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="e.g., Proposal walkthrough call with Apex Retail"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Type
              </label>
              <select
                value={taskType}
                onChange={(e) =>
                  setTaskType(e.target.value as TaskItem['taskType'])
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600"
              >
                <option value="FollowUp">Follow-Up</option>
                <option value="Task">Task</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as TaskItem['priority'])
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600"
              >
                <option value="Low">Low</option>
                <option value="Normal">Normal</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Status
              </label>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as TaskItem['status'])
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600"
              >
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Due Date &amp; Time ({workspace.timeZone})
              </label>
              <input
                type="datetime-local"
                required
                value={dueLocal}
                onChange={(e) => {
                  setDueLocal(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Reminder Date &amp; Time{' '}
                <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <input
                type="datetime-local"
                value={remindLocal}
                onChange={(e) => {
                  setRemindLocal(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600"
              />
            </div>
          </div>

          {canAssign && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Assigned Employee
              </label>
              <select
                value={assignedEmployeeId}
                onChange={(e) => setAssignedEmployeeId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600"
              >
                {assignableEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Optional Linked Record */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
            <label className="mb-2 block text-xs font-semibold text-slate-700">
              Linked CRM Record (Optional)
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <select
                value={relatedEntityType}
                onChange={(e) => {
                  setRelatedEntityType(
                    e.target.value as
                      | 'None'
                      | 'Lead'
                      | 'Company'
                      | 'Contact'
                      | 'Deal'
                  );
                  setEntitySearch('');
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-600"
              >
                <option value="None">Standalone (No Link)</option>
                <option value="Lead">Lead</option>
                <option value="Company">Company</option>
                <option value="Contact">Contact</option>
                <option value="Deal">Deal</option>
              </select>

              {relatedEntityType !== 'None' && (
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={entitySearch}
                    onChange={(e) => setEntitySearch(e.target.value)}
                    placeholder={`Filter ${relatedEntityType}...`}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-600"
                  />
                  <select
                    value={resolvedEntityId}
                    onChange={(e) => setRelatedEntityId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-600"
                  >
                    {entityOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Description / Notes
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Agenda, call notes, or follow-up checklist..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              {isEditing ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
