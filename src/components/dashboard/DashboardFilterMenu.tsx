'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Filter } from 'lucide-react';
import {
  getDateRangePresets,
  getDateRangeValidationError,
  getWorkspaceTodayString,
} from '@/lib/dateRange';
import { Button } from '@/components/ui';

export interface DashboardFilterValues {
  dateFrom: string;
  dateTo: string;
  pipelineId: string;
  targetEmployeeId: string;
}

export interface DashboardFilterButtonProps {
  open: boolean;
  activeFilterCount: number;
  onToggle: () => void;
  buttonRef?: React.RefObject<HTMLButtonElement | null>;
}

export function DashboardFilterButton({
  open,
  activeFilterCount,
  onToggle,
  buttonRef,
}: DashboardFilterButtonProps) {
  return (
    <Button
      ref={buttonRef}
      type="button"
      variant={open ? 'primary' : 'secondary'}
      size="sm"
      aria-expanded={open}
      aria-controls="dashboard-filter-panel"
      icon={<Filter className="h-3.5 w-3.5" />}
      onClick={onToggle}
    >
      <span className="inline-flex items-center gap-1.5">
        Filter
        {activeFilterCount > 0 && (
          <span
            className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-semibold ${
              open
                ? 'bg-white/25 text-white'
                : 'bg-[var(--accent)] text-white'
            }`}
          >
            {activeFilterCount}
          </span>
        )}
      </span>
    </Button>
  );
}

export interface DashboardFilterPanelProps {
  open: boolean;
  timeZone: string;
  applied: DashboardFilterValues;
  defaultPipelineId: string;
  pipelines: Array<{ id: string; name: string }>;
  employees: Array<{ id: string; fullName: string }>;
  inlineError?: string | null;
  onApply: (next: DashboardFilterValues) => void;
  onClose: () => void;
}

const INPUT_CLASS =
  'h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none';

export function DashboardFilterPanel({
  open,
  timeZone,
  applied,
  defaultPipelineId,
  pipelines,
  employees,
  inlineError,
  onApply,
  onClose,
}: DashboardFilterPanelProps) {
  const [draft, setDraft] = useState<DashboardFilterValues>(applied);
  const panelRef = useRef<HTMLDivElement>(null);

  const presets = useMemo(() => getDateRangePresets(timeZone), [timeZone]);

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => setDraft(applied));
    return () => cancelAnimationFrame(id);
  }, [open, applied]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const dateError = getDateRangeValidationError(draft.dateFrom, draft.dateTo);

  const handleClear = () => {
    const today = getWorkspaceTodayString(timeZone);
    setDraft({
      dateFrom: today,
      dateTo: today,
      pipelineId: defaultPipelineId,
      targetEmployeeId: '',
    });
  };

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveTo = draft.dateFrom && !draft.dateTo ? draft.dateFrom : draft.dateTo;
    if (getDateRangeValidationError(draft.dateFrom, effectiveTo)) return;
    onApply({ ...draft, dateTo: effectiveTo });
  };

  return (
    <div
      id="dashboard-filter-panel"
      ref={panelRef}
      role="region"
      aria-label="Dashboard filters"
      className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5"
    >
      <form onSubmit={handleApply} className="space-y-3">
        {/* Evenly distributed horizontal controls (no dead right-side space) */}
        <div
          className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${
            employees.length > 1 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
          }`}
        >
          <div className="space-y-1">
            <label
              htmlFor="dash-filter-from"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              From
            </label>
            <input
              id="dash-filter-from"
              name="dateFrom"
              type="date"
              value={draft.dateFrom}
              onChange={(e) => {
                const nextFrom = e.target.value;
                setDraft((prev) => ({
                  ...prev,
                  dateFrom: nextFrom,
                  dateTo:
                    nextFrom && (!prev.dateTo || prev.dateTo < nextFrom)
                      ? nextFrom
                      : prev.dateTo,
                }));
              }}
              className={INPUT_CLASS}
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="dash-filter-to"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              To
            </label>
            <input
              id="dash-filter-to"
              name="dateTo"
              type="date"
              value={draft.dateTo}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, dateTo: e.target.value }))
              }
              className={INPUT_CLASS}
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="dash-filter-pipeline"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Pipeline
            </label>
            <select
              id="dash-filter-pipeline"
              name="pipelineId"
              value={draft.pipelineId}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, pipelineId: e.target.value }))
              }
              className={INPUT_CLASS}
            >
              {pipelines.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {employees.length > 1 && (
            <div className="space-y-1">
              <label
                htmlFor="dash-filter-employee"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Employee
              </label>
              <select
                id="dash-filter-employee"
                name="targetEmployeeId"
                value={draft.targetEmployeeId}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    targetEmployeeId: e.target.value,
                  }))
                }
                className={INPUT_CLASS}
              >
                <option value="">All</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Larger, clearer preset chips + right-aligned Clear / Apply */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {presets.map((preset) => {
              const active =
                draft.dateFrom === preset.dateFrom &&
                draft.dateTo === preset.dateTo;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      dateFrom: preset.dateFrom,
                      dateTo: preset.dateTo,
                    }))
                  }
                  className={`rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm'
                      : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 hover:bg-[var(--surface)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            {(dateError || inlineError) && (
              <span role="alert" className="ml-1 text-xs font-medium text-red-600">
                {dateError || inlineError}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              type="button"
              onClick={handleClear}
            >
              Clear
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              disabled={Boolean(dateError)}
            >
              Apply
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
