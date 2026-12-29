'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, Search, X } from 'lucide-react';
import { TaskItem } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import {
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { ApiError } from '@/lib/api/client';
import { leadsApi } from '@/lib/api/leads';
import { companiesApi } from '@/lib/api/companies';
import { contactsApi } from '@/lib/api/contacts';
import { dealsApi } from '@/lib/api/deals';
import {
  BackendTaskRelatedEntityType,
  ResolvedRelatedEntityDto,
  tasksApi,
  toBackendTaskStatus,
} from '@/lib/api/tasks';
import {
  dateTimeLocalInTimeZoneToIso,
  isoToDateTimeLocalInTimeZone,
} from '@/lib/formatters';
import { Button, Input, Select, Textarea } from '@/components/ui';
import { Modal } from '@/components/shared/Modal';

interface TaskFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTask?: TaskItem | null;
  initialRelatedEntity?: ResolvedRelatedEntityDto | null;
  initialDueAt?: string | null;
  expectedVersion?: number;
  onSaved?: () => void;
}

interface EntityOption {
  id: string;
  label: string;
}

function getDefaultDueLocal(timeZone: string): string {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return isoToDateTimeLocalInTimeZone(tomorrow.toISOString(), timeZone);
}

export function TaskFormModal({
  isOpen,
  onClose,
  initialTask,
  initialRelatedEntity,
  initialDueAt,
  expectedVersion = 0,
  onSaved,
}: TaskFormModalProps) {
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const { employees: assignableEmployees } = useEmployeeOptions();

  const canAssign = hasAction(permissions, 'Tasks', 'Assign');
  const timeZone = workspace.timeZone || 'UTC';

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
    initialTask?.dueAt
      ? isoToDateTimeLocalInTimeZone(initialTask.dueAt, timeZone)
      : initialDueAt
      ? isoToDateTimeLocalInTimeZone(initialDueAt, timeZone)
      : getDefaultDueLocal(timeZone)
  );
  const [remindLocal, setRemindLocal] = useState(
    initialTask?.remindAt
      ? isoToDateTimeLocalInTimeZone(initialTask.remindAt, timeZone)
      : ''
  );
  const [assignedEmployeeId, setAssignedEmployeeId] = useState(
    initialTask?.assignedEmployeeId ?? currentUser.id
  );
  const [relatedEntityType, setRelatedEntityType] = useState<
    'None' | BackendTaskRelatedEntityType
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
  const [entityOptions, setEntityOptions] = useState<EntityOption[]>([]);
  const [entityLoading, setEntityLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Async search for active related entities whenever type or search query changes
  useEffect(() => {
    if (!isOpen || relatedEntityType === 'None') return;
    let active = true;
    const timer = window.setTimeout(() => {
      setEntityLoading(true);
      const search = entitySearch.trim() || undefined;

      let req: Promise<EntityOption[]>;
      if (relatedEntityType === 'Lead') {
        req = leadsApi
          .listLeads({ search, isArchived: false, limit: 20 })
          .then((res) =>
            res.items.map((l) => ({
              id: l.id ?? l._id ?? '',
              label: l.companyName
                ? `${l.fullName} (${l.companyName})`
                : l.fullName,
            }))
          );
      } else if (relatedEntityType === 'Company') {
        req = companiesApi
          .listCompanies({ search, isArchived: false, limit: 20 })
          .then((res) =>
            res.items.map((c) => ({
              id: c.id ?? c._id ?? '',
              label: c.companyName,
            }))
          );
      } else if (relatedEntityType === 'Contact') {
        req = contactsApi
          .listContacts({ search, isArchived: false, limit: 20 })
          .then((res) =>
            res.items.map((c) => ({
              id: c.id ?? c._id ?? '',
              label: c.email ? `${c.fullName} (${c.email})` : c.fullName,
            }))
          );
      } else {
        req = dealsApi
          .listDeals({ search, isArchived: false, limit: 20 })
          .then((res) =>
            res.items.map((d) => ({
              id: d.id ?? d._id ?? '',
              label: d.dealName,
            }))
          );
      }

      req
        .then((opts) => {
          if (!active) return;
          // Ensure currently selected entity remains visible in edit mode
          if (
            initialRelatedEntity &&
            initialRelatedEntity.type === relatedEntityType &&
            initialRelatedEntity.id &&
            !opts.some((o) => o.id === initialRelatedEntity.id)
          ) {
            opts.unshift({
              id: initialRelatedEntity.id,
              label: initialRelatedEntity.label,
            });
          }
          setEntityOptions(opts);
        })
        .catch(() => {
          if (active) setEntityOptions([]);
        })
        .finally(() => {
          if (active) setEntityLoading(false);
        });
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isOpen, relatedEntityType, entitySearch, initialRelatedEntity]);

  if (!isOpen) return null;

  const mapServerErrors = (err: ApiError) => {
    const nextFieldErrors: Record<string, string> = {};
    if (Array.isArray(err.details)) {
      for (const issue of err.details) {
        if (
          issue &&
          typeof issue === 'object' &&
          'path' in issue &&
          'message' in issue
        ) {
          const path = Array.isArray((issue as { path: unknown }).path)
            ? String((issue as { path: unknown[] }).path[0] ?? '')
            : String((issue as { path: unknown }).path ?? '');
          const message = String((issue as { message: unknown }).message ?? '');
          if (path && message) nextFieldErrors[path] = message;
        }
      }
    }
    setFieldErrors(nextFieldErrors);
    setFormError(
      err.code === 'VERSION_CONFLICT'
        ? 'This task was updated by someone else. Close this modal, reload, and try again.'
        : err.message
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const trimmedTitle = taskTitle.trim();
    if (!trimmedTitle) {
      setFieldErrors({ taskTitle: 'Task title is required.' });
      return;
    }

    const dueAtIso = dateTimeLocalInTimeZoneToIso(dueLocal, timeZone);
    if (!dueAtIso) {
      setFieldErrors({ dueAt: 'Please enter a valid due date and time.' });
      return;
    }

    let remindAtIso: string | null = null;
    if (remindLocal.trim()) {
      remindAtIso = dateTimeLocalInTimeZoneToIso(remindLocal, timeZone);
      if (!remindAtIso) {
        setFieldErrors({
          remindAt: 'Please enter a valid reminder date and time.',
        });
        return;
      }
      if (Date.parse(remindAtIso) > Date.parse(dueAtIso)) {
        setFieldErrors({
          remindAt: 'Reminder time must be before or equal to the due time.',
        });
        return;
      }
    }

    if (relatedEntityType !== 'None' && !relatedEntityId) {
      setFieldErrors({
        relatedEntityId: `Please select an active ${relatedEntityType}.`,
      });
      return;
    }

    setSubmitting(true);
    try {
      const entityFields =
        relatedEntityType === 'None'
          ? { relatedEntityType: null, relatedEntityId: null }
          : { relatedEntityType, relatedEntityId };

      if (initialTask) {
        await tasksApi.updateTask(initialTask.id, {
          taskTitle: trimmedTitle,
          taskType,
          description: description.trim() || null,
          priority,
          status: toBackendTaskStatus(status),
          dueAt: dueAtIso,
          remindAt: remindAtIso,
          ...(canAssign ? { assignedEmployeeId } : {}),
          ...entityFields,
          expectedVersion,
        });
      } else {
        await tasksApi.createTask({
          taskTitle: trimmedTitle,
          taskType,
          description: description.trim() || undefined,
          priority,
          status: toBackendTaskStatus(status),
          dueAt: dueAtIso,
          remindAt: remindAtIso,
          ...(canAssign && assignedEmployeeId ? { assignedEmployeeId } : {}),
          ...(relatedEntityType !== 'None' ? entityFields : {}),
        });
      }

      onSaved?.();
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        mapServerErrors(err);
      } else {
        setFormError('Failed to save task.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel={initialTask ? 'Edit Task' : 'New Task / Follow-up'}
      isSubmitting={submitting}
      maxWidthClassName="max-w-lg"
      panelClassName="max-h-[90vh] overflow-y-auto rounded-[var(--radius-md)] shadow-[var(--shadow-popover)]"
    >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              {initialTask ? 'Edit Task' : 'New Task / Follow-up'}
            </h2>
            <p className="text-[12px] text-[var(--text-secondary)]">
              Times are saved in UTC using workspace timezone ({timeZone}).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5">
          {formError && (
            <div className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-3 py-2 text-[12px] text-[var(--status-lost)]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <Input
              label="Task Title"
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="e.g. Follow up on proposal pricing"
            />
            {fieldErrors.taskTitle && (
              <p className="mt-1 text-[11px] text-[var(--status-lost)]">
                {fieldErrors.taskTitle}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              label="Type"
              value={taskType}
              onChange={(e) =>
                setTaskType(e.target.value as TaskItem['taskType'])
              }
            >
              <option value="FollowUp">Follow-up</option>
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
              onChange={(e) => setStatus(e.target.value as TaskItem['status'])}
            >
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Input
                label={`Due Date & Time (${timeZone})`}
                type="datetime-local"
                required
                value={dueLocal}
                onChange={(e) => setDueLocal(e.target.value)}
              />
              {fieldErrors.dueAt && (
                <p className="mt-1 text-[11px] text-[var(--status-lost)]">
                  {fieldErrors.dueAt}
                </p>
              )}
            </div>

            <div>
              <Input
                label="Reminder (Optional)"
                type="datetime-local"
                value={remindLocal}
                onChange={(e) => setRemindLocal(e.target.value)}
              />
              {fieldErrors.remindAt && (
                <p className="mt-1 text-[11px] text-[var(--status-lost)]">
                  {fieldErrors.remindAt}
                </p>
              )}
            </div>
          </div>

          {canAssign && (
            <Select
              label="Assigned To"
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

          <div className="space-y-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-3">
            <Select
              label="Related Record"
              value={relatedEntityType}
              onChange={(e) => {
                const nextType = e.target.value as
                  | 'None'
                  | BackendTaskRelatedEntityType;
                setRelatedEntityType(nextType);
                setRelatedEntityId('');
                setEntitySearch('');
                setEntityOptions([]);
              }}
            >
              <option value="None">Standalone (No linked record)</option>
              <option value="Lead">Lead</option>
              <option value="Company">Company</option>
              <option value="Contact">Contact</option>
              <option value="Deal">Deal</option>
            </Select>

            {relatedEntityType !== 'None' && (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                  <Input
                    value={entitySearch}
                    onChange={(e) => setEntitySearch(e.target.value)}
                    placeholder={`Search active ${relatedEntityType.toLowerCase()}s...`}
                    className="pl-8"
                  />
                </div>
                <Select
                  label={`Select ${relatedEntityType} *`}
                  value={relatedEntityId}
                  onChange={(e) => setRelatedEntityId(e.target.value)}
                  disabled={entityLoading}
                >
                  <option value="">
                    {entityLoading
                      ? 'Searching...'
                      : `Choose a ${relatedEntityType.toLowerCase()}...`}
                  </option>
                  {entityOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
                {(fieldErrors.relatedEntityId ||
                  fieldErrors.relatedEntityType) && (
                  <p className="text-[11px] text-[var(--status-lost)]">
                    {fieldErrors.relatedEntityId ||
                      fieldErrors.relatedEntityType}
                  </p>
                )}
              </div>
            )}
          </div>

          <Textarea
            label="Description (Optional)"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Add context, call agenda, or follow-up notes..."
          />

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? 'Saving...'
                : initialTask
                ? 'Save Changes'
                : 'Create Task'}
            </Button>
          </div>
        </form>
    </Modal>
  );
}
