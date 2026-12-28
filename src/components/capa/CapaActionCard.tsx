'use client';

import React, { useState } from 'react';
import { Check, Plus, XCircle } from 'lucide-react';
import {
  capaApi,
  CapaActionDto,
  CapaActionType,
} from '@/lib/api/capa';
import { Employee } from '@/types/crm';
import { formatDateTime } from '@/lib/formatters';
import { Button, Input, Select } from '@/components/ui';
import { statusBadgeClasses } from './capaHelpers';

export interface CapaActionCardProps {
  capaId: string;
  actionType: CapaActionType;
  actions: CapaActionDto[];
  employees: Employee[];
  timeZone: string;
  canEdit: boolean;
  isTerminal: boolean;
  currentUserId: string;
  onChanged: () => void;
  onError: (err: unknown, fallback?: string) => void;
  onSuccess: (title: string) => void;
}

export function CapaActionCard({
  capaId,
  actionType,
  actions,
  employees,
  timeZone,
  canEdit,
  isTerminal,
  currentUserId,
  onChanged,
  onError,
  onSuccess,
}: CapaActionCardProps) {
  const [adding, setAdding] = useState(false);
  const [description, setDescription] = useState('');
  const [assignedEmployeeId, setAssignedEmployeeId] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(0);

  React.useEffect(() => {
    const id = requestAnimationFrame(() => setNowMs(Date.now()));
    return () => cancelAnimationFrame(id);
  }, [actions]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || !assignedEmployeeId || !dueAt) return;
    setSubmitting(true);
    try {
      await capaApi.addAction(capaId, {
        actionType,
        description: description.trim(),
        assignedEmployeeId,
        dueAt: new Date(dueAt).toISOString(),
      });
      setDescription('');
      setAssignedEmployeeId('');
      setDueAt('');
      setAdding(false);
      onSuccess(`${actionType} action added`);
      onChanged();
    } catch (err) {
      onError(err, `Failed to add ${actionType.toLowerCase()} action.`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleComplete = async (action: CapaActionDto) => {
    setBusyActionId(action.id);
    try {
      await capaApi.updateAction(capaId, action.id, {
        status: 'Done',
        expectedVersion: action.version,
      });
      onSuccess('Action marked Done');
      onChanged();
    } catch (err) {
      onError(err, 'Failed to update action.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleCancel = async (action: CapaActionDto) => {
    setBusyActionId(action.id);
    try {
      await capaApi.cancelAction(capaId, action.id);
      onSuccess('Action cancelled');
      onChanged();
    } catch (err) {
      onError(err, 'Failed to cancel action.');
    } finally {
      setBusyActionId(null);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
          {actionType} Actions ({actions.length})
        </h3>
        {canEdit && !isTerminal && !adding && (
          <Button
            size="sm"
            variant="secondary"
            icon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => setAdding(true)}
          >
            Add {actionType}
          </Button>
        )}
      </div>

      {adding && (
        <form
          onSubmit={handleAdd}
          className="space-y-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3"
        >
          <Input
            id={`action-desc-${actionType}`}
            name="description"
            label="Description"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={`Describe the ${actionType.toLowerCase()} action...`}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              id={`action-assignee-${actionType}`}
              name="assignedEmployeeId"
              label="Assignee"
              required
              value={assignedEmployeeId}
              onChange={(e) => setAssignedEmployeeId(e.target.value)}
            >
              <option value="">Select employee...</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName}
                </option>
              ))}
            </Select>
            <Input
              id={`action-due-${actionType}`}
              name="dueAt"
              type="date"
              label="Due Date"
              required
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="secondary"
              type="button"
              onClick={() => setAdding(false)}
            >
              Cancel
            </Button>
            <Button size="sm" variant="primary" type="submit" loading={submitting}>
              Save Action
            </Button>
          </div>
        </form>
      )}

      {actions.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">
          No {actionType.toLowerCase()} actions added yet.
        </p>
      ) : (
        <div className="space-y-2">
          {actions.map((action) => {
            const isOverdue =
              (action.status === 'Pending' || action.status === 'InProgress') &&
              Date.parse(action.dueAt) < nowMs;
            const canAct =
              canEdit || action.assignedEmployeeId === currentUserId;

            return (
              <div
                key={action.id}
                className={`rounded-[var(--radius-sm)] border p-3 ${
                  isOverdue
                    ? 'border-red-300 bg-red-50/50'
                    : 'border-[var(--border)] bg-[var(--surface-subtle)]/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm text-[var(--text-primary)]">
                      {action.description}
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      Assignee: {action.assignedEmployeeName ?? 'Employee'} · Due:{' '}
                      <span className={isOverdue ? 'font-semibold text-red-600' : ''}>
                        {formatDateTime(action.dueAt, timeZone)}
                        {isOverdue ? ' (Overdue)' : ''}
                      </span>
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusBadgeClasses(
                      action.status
                    )}`}
                  >
                    {action.status}
                  </span>
                </div>

                {canAct &&
                  (action.status === 'Pending' ||
                    action.status === 'InProgress') && (
                    <div className="mt-2 flex gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busyActionId === action.id}
                        icon={<Check className="h-3.5 w-3.5" />}
                        onClick={() => handleComplete(action)}
                      >
                        Mark Done
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={busyActionId === action.id}
                        icon={<XCircle className="h-3.5 w-3.5" />}
                        onClick={() => handleCancel(action)}
                      >
                        Cancel
                      </Button>
                    </div>
                  )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
