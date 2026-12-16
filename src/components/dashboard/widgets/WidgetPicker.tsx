'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Check,
  CheckSquare,
  IndianRupee,
  LineChart as LineChartIcon,
  Percent,
  PieChart as PieChartIcon,
  Plus,
  Search,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  DashboardWidgetDefinition,
  DashboardWidgetId,
  WidgetChartType,
} from './types';

interface WidgetPickerProps {
  open: boolean;
  onClose: () => void;
  availableWidgets: DashboardWidgetDefinition[];
  addedWidgetIds: Set<DashboardWidgetId>;
  onAdd: (id: DashboardWidgetId) => void;
  onRemove: (id: DashboardWidgetId) => void;
}

const WIDGET_ICON_MAP: Record<DashboardWidgetId, React.ReactNode> = {
  totalLeads: <Users className="h-4 w-4" />,
  totalIncome: <IndianRupee className="h-4 w-4" />,
  activeEmployees: <UserCheck className="h-4 w-4" />,
  openPipelineValue: <TrendingUp className="h-4 w-4" />,
  conversionRate: <Percent className="h-4 w-4" />,
  overdueTasks: <CheckSquare className="h-4 w-4" />,
  leadsByStatus: <PieChartIcon className="h-4 w-4" />,
  leadsBySource: <BarChart3 className="h-4 w-4" />,
  revenueTrend: <LineChartIcon className="h-4 w-4" />,
  dealsByStage: <BarChart3 className="h-4 w-4" />,
  employeePerformance: <Activity className="h-4 w-4" />,
  tasksCompletedVsOverdue: <BarChart3 className="h-4 w-4" />,
};

function WidgetPreviewThumbnail({ chartType }: { chartType: WidgetChartType }) {
  switch (chartType) {
    case 'number':
      return (
        <svg
          width="44"
          height="28"
          viewBox="0 0 44 28"
          fill="none"
          aria-hidden="true"
          className="shrink-0 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-1"
        >
          <rect x="4" y="5" width="16" height="3" rx="1.5" fill="var(--text-muted)" opacity="0.45" />
          <rect x="4" y="12" width="24" height="6" rx="1.5" fill="var(--accent)" />
          <rect x="4" y="21" width="12" height="2.5" rx="1.25" fill="var(--status-won)" opacity="0.7" />
        </svg>
      );
    case 'donut':
      return (
        <svg
          width="44"
          height="28"
          viewBox="0 0 44 28"
          fill="none"
          aria-hidden="true"
          className="shrink-0 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)]"
        >
          <circle cx="22" cy="14" r="8" stroke="var(--border-strong)" strokeWidth="4" />
          <circle
            cx="22"
            cy="14"
            r="8"
            stroke="var(--accent)"
            strokeWidth="4"
            strokeDasharray="28 50"
            strokeLinecap="round"
            transform="rotate(-90 22 14)"
          />
        </svg>
      );
    case 'line':
      return (
        <svg
          width="44"
          height="28"
          viewBox="0 0 44 28"
          fill="none"
          aria-hidden="true"
          className="shrink-0 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)]"
        >
          <path
            d="M6 21L14 16L22 18L30 10L38 7"
            stroke="var(--accent)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="38" cy="7" r="2" fill="var(--accent)" />
        </svg>
      );
    case 'horizontalBar':
      return (
        <svg
          width="44"
          height="28"
          viewBox="0 0 44 28"
          fill="none"
          aria-hidden="true"
          className="shrink-0 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)]"
        >
          <rect x="7" y="6" width="28" height="3.5" rx="1.5" fill="var(--accent)" />
          <rect x="7" y="12.5" width="20" height="3.5" rx="1.5" fill="var(--accent)" opacity="0.7" />
          <rect x="7" y="19" width="13" height="3.5" rx="1.5" fill="var(--text-muted)" opacity="0.5" />
        </svg>
      );
    case 'stackedBar':
      return (
        <svg
          width="44"
          height="28"
          viewBox="0 0 44 28"
          fill="none"
          aria-hidden="true"
          className="shrink-0 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)]"
        >
          <rect x="8" y="12" width="5" height="10" rx="1" fill="var(--accent)" />
          <rect x="8" y="7" width="5" height="4" rx="1" fill="var(--status-lost)" opacity="0.75" />
          <rect x="19" y="10" width="5" height="12" rx="1" fill="var(--accent)" />
          <rect x="19" y="6" width="5" height="3" rx="1" fill="var(--status-lost)" opacity="0.75" />
          <rect x="30" y="14" width="5" height="8" rx="1" fill="var(--accent)" />
          <rect x="30" y="9" width="5" height="4" rx="1" fill="var(--status-lost)" opacity="0.75" />
        </svg>
      );
    case 'bar':
    default:
      return (
        <svg
          width="44"
          height="28"
          viewBox="0 0 44 28"
          fill="none"
          aria-hidden="true"
          className="shrink-0 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)]"
        >
          <rect x="8" y="14" width="5" height="8" rx="1" fill="var(--accent)" opacity="0.6" />
          <rect x="16" y="9" width="5" height="13" rx="1" fill="var(--accent)" />
          <rect x="24" y="12" width="5" height="10" rx="1" fill="var(--accent)" opacity="0.8" />
          <rect x="32" y="6" width="5" height="16" rx="1" fill="var(--accent)" />
        </svg>
      );
  }
}

export function WidgetPicker({
  open,
  onClose,
  availableWidgets,
  addedWidgetIds,
  onAdd,
  onRemove,
}: WidgetPickerProps) {
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return availableWidgets;
    return availableWidgets.filter(
      (w) =>
        w.title.toLowerCase().includes(q) ||
        w.description.toLowerCase().includes(q)
    );
  }, [availableWidgets, query]);

  const numberWidgets = useMemo(
    () => filtered.filter((w) => w.category === 'number'),
    [filtered]
  );

  const graphWidgets = useMemo(
    () => filtered.filter((w) => w.category === 'graph'),
    [filtered]
  );

  if (!open) return null;

  const renderGroup = (
    groupTitle: string,
    items: DashboardWidgetDefinition[]
  ) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-2">
        <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          {groupTitle}
        </p>
        <div className="space-y-1.5">
          {items.map((widget) => {
            const isAdded = addedWidgetIds.has(widget.id);
            return (
              <div
                key={widget.id}
                className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-2.5 transition-colors hover:bg-[var(--surface-subtle)]"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]">
                  {WIDGET_ICON_MAP[widget.id]}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                    {widget.title}
                  </p>
                  <p className="truncate text-xs text-[var(--text-muted)]">
                    {widget.description}
                  </p>
                </div>
                <WidgetPreviewThumbnail chartType={widget.chartType} />
                {isAdded ? (
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--accent-tint)] px-2 py-1 text-[11px] font-medium text-[var(--accent-text)]">
                      <Check className="h-3 w-3" />
                      Added
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemove(widget.id)}
                      aria-label={`Remove ${widget.title}`}
                      className="rounded-[var(--radius-sm)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--status-lost)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onAdd(widget.id)}
                    aria-label={`Add ${widget.title}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-tint)] hover:text-[var(--accent-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    Add
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Mobile backdrop */}
      <div
        className="fixed inset-0 z-40 bg-[var(--backdrop)] sm:hidden"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Desktop popover / Mobile bottom sheet */}
      <div
        role="dialog"
        aria-modal="false"
        aria-label="Add to dashboard"
        className="fixed inset-x-0 bottom-0 z-50 flex max-h-[82vh] flex-col rounded-t-[16px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-popover)] animate-[widget-picker-in_180ms_var(--ease-out)] motion-reduce:animate-none sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-2 sm:max-h-[540px] sm:w-[420px] sm:rounded-[var(--radius-md)]"
      >
        <style>{`
          @keyframes widget-picker-in {
            from {
              opacity: 0;
              transform: translateY(6px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }
        `}</style>

        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Add to dashboard
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close widget picker"
            className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search */}
        <div className="border-b border-[var(--border)] px-4 py-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search widgets..."
              aria-label="Search widgets"
              className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)] focus:bg-[var(--surface)]"
            />
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--text-muted)]">
              No matching widgets found.
            </p>
          ) : (
            <>
              {renderGroup('Numbers', numberWidgets)}
              {renderGroup('Graphs', graphWidgets)}
            </>
          )}
        </div>
      </div>
    </>
  );
}
