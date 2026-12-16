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
import { Button, Input, Select, Textarea } from '@/components/ui';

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--backdrop)] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Edit Task / Follow-Up' : 'Create Task / Follow-Up'}
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-popover)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              {isEditing ? 'Edit Task / Follow-Up' : 'Create Task / Follow-Up'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {workspace.companyName} · Timezone: {workspace.timeZone}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {validationError && (
            <div className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-3 py-2 text-xs text-[var(--status-lost)]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          <Input
            label="Task Title"
            required
            value={taskTitle}
            onChange={(e) => {
              setTaskTitle(e.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder="e.g., Proposal walkthrough call with Apex Retail"
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Select
              label="Type"
              value={taskType}
              onChange={(e) =>
                setTaskType(e.target.value as TaskItem['taskType'])
              }
            >
              <option value="FollowUp">Follow-Up</option>
              <option value="Task">Task</option>
            </Select>

            <Select
              label="Priority"
              value={priority}
              onChange={(e) =>
                setPriority(e.target.value as TaskItem['priority'])
              }
            >
              <option value="Low">Low</option>
              <option value="Normal">Normal</option>
              <option value="High">High</option>
              <option value="Urgent">Urgent</option>
            </Select>

            <Select
              label="Status"
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as TaskItem['status'])
              }
            >
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label={`Due Date & Time (${workspace.timeZone})`}
              type="datetime-local"
              required
              value={dueLocal}
              onChange={(e) => {
                setDueLocal(e.target.value);
                if (validationError) setValidationError(null);
              }}
            />

            <Input
              label="Reminder Date & Time (Optional)"
              type="datetime-local"
              value={remindLocal}
              onChange={(e) => {
                setRemindLocal(e.target.value);
                if (validationError) setValidationError(null);
              }}
            />
          </div>

          {canAssign && (
            <Select
              label="Assigned Employee"
              value={assignedEmployeeId}
              onChange={(e) => setAssignedEmployeeId(e.target.value)}
            >
              {assignableEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName}
                </option>
              ))}
            </Select>
          )}

          {/* Optional Linked Record */}
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5">
            <label className="mb-2 block text-[13px] font-medium text-[var(--text-primary)]">
              Linked CRM Record (Optional)
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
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
              >
                <option value="None">Standalone (No Link)</option>
                <option value="Lead">Lead</option>
                <option value="Company">Company</option>
                <option value="Contact">Contact</option>
                <option value="Deal">Deal</option>
              </Select>

              {relatedEntityType !== 'None' && (
                <div className="space-y-1.5">
                  <Input
                    value={entitySearch}
                    onChange={(e) => setEntitySearch(e.target.value)}
                    placeholder={`Filter ${relatedEntityType}...`}
                  />
                  <Select
                    value={resolvedEntityId}
                    onChange={(e) => setRelatedEntityId(e.target.value)}
                  >
                    {entityOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </div>
          </div>

          <Textarea
            label="Description / Notes"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Agenda, call notes, or follow-up checklist..."
          />

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {isEditing ? 'Save Changes' : 'Create Task'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
