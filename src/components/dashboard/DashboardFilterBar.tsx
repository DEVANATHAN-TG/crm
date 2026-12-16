'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Users,
} from 'lucide-react';
import { Employee } from '@/types/crm';
import {
  CustomDateRange,
  DATE_RANGE_OPTIONS,
  DateRangePreset,
} from './dashboardFilters';

interface DashboardFilterBarProps {
  dateRange: DateRangePreset;
  onDateRangeChange: (range: DateRangePreset) => void;
  customDateRange: CustomDateRange;
  onCustomDateRangeChange: (range: CustomDateRange) => void;
  employeeId: string;
  onEmployeeChange: (id: string) => void;
  accessibleEmployees: Employee[];
  onReset: () => void;
}

const WEEKDAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function toYmd(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function formatShortDate(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return ymd;
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3])
  );
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function DashboardFilterBar({
  dateRange,
  onDateRangeChange,
  customDateRange,
  onCustomDateRangeChange,
  employeeId,
  onEmployeeChange,
  accessibleEmployees,
  onReset,
}: DashboardFilterBarProps) {
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [isEmployeeOpen, setIsEmployeeOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState<{
    year: number;
    month: number;
  } | null>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  const employeeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const now = new Date();
      setViewMonth({ year: now.getFullYear(), month: now.getMonth() });
    });
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (!isCalendarOpen && !isEmployeeOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        isCalendarOpen &&
        calendarRef.current &&
        !calendarRef.current.contains(target)
      ) {
        setIsCalendarOpen(false);
      }
      if (
        isEmployeeOpen &&
        employeeRef.current &&
        !employeeRef.current.contains(target)
      ) {
        setIsEmployeeOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isCalendarOpen, isEmployeeOpen]);

  const hasCustomFilters = dateRange !== 'all' || employeeId !== 'all';

  const dateTooltip = useMemo(() => {
    if (dateRange !== 'custom') {
      return (
        DATE_RANGE_OPTIONS.find((opt) => opt.value === dateRange)?.label ??
        'All Time'
      );
    }
    const { startDate, endDate } = customDateRange;
    if (startDate && endDate) {
      if (startDate === endDate) return formatShortDate(startDate);
      return `${formatShortDate(startDate)} – ${formatShortDate(endDate)}`;
    }
    if (startDate) return `From ${formatShortDate(startDate)}`;
    if (endDate) return `Until ${formatShortDate(endDate)}`;
    return 'Custom Date';
  }, [dateRange, customDateRange]);

  const selectedEmployeeName = useMemo(() => {
    if (employeeId === 'all') {
      return `All (${accessibleEmployees.length})`;
    }
    return (
      accessibleEmployees.find((e) => e.id === employeeId)?.fullName ??
      'Selected Employee'
    );
  }, [employeeId, accessibleEmployees]);

  const calendarDays = useMemo(() => {
    if (!viewMonth) return [];
    const firstDayOfMonth = new Date(viewMonth.year, viewMonth.month, 1);
    const startWeekday = firstDayOfMonth.getDay();
    const daysInMonth = new Date(
      viewMonth.year,
      viewMonth.month + 1,
      0
    ).getDate();

    const cells: Array<{ day: number; ymd: string } | null> = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({
        day,
        ymd: toYmd(viewMonth.year, viewMonth.month, day),
      });
    }
    return cells;
  }, [viewMonth]);

  const handlePrevMonth = () => {
    setViewMonth((prev) => {
      if (!prev) return prev;
      return prev.month === 0
        ? { year: prev.year - 1, month: 11 }
        : { year: prev.year, month: prev.month - 1 };
    });
  };

  const handleNextMonth = () => {
    setViewMonth((prev) => {
      if (!prev) return prev;
      return prev.month === 11
        ? { year: prev.year + 1, month: 0 }
        : { year: prev.year, month: prev.month + 1 };
    });
  };

  const handleSelectPreset = (preset: Exclude<DateRangePreset, 'custom'>) => {
    onDateRangeChange(preset);
    setIsCalendarOpen(false);
  };

  const handleCalendarDayClick = (ymd: string) => {
    onDateRangeChange('custom');
    const { startDate, endDate } = customDateRange;

    if (
      dateRange !== 'custom' ||
      !startDate ||
      (startDate && endDate && startDate !== endDate)
    ) {
      onCustomDateRangeChange({ startDate: ymd, endDate: ymd });
      return;
    }

    if (ymd < startDate) {
      onCustomDateRangeChange({ startDate: ymd, endDate: startDate });
    } else {
      onCustomDateRangeChange({ startDate, endDate: ymd });
    }
  };

  const handleDateInputChange = (
    field: 'startDate' | 'endDate',
    value: string
  ) => {
    onDateRangeChange('custom');
    const next = { ...customDateRange, [field]: value };
    if (next.startDate && next.endDate && next.startDate > next.endDate) {
      if (field === 'startDate') {
        next.endDate = value;
      } else {
        next.startDate = value;
      }
    }
    onCustomDateRangeChange(next);
  };

  return (
    <div className="flex items-center gap-2">
      {/* Calendar Icon Filter */}
      <div className="relative" ref={calendarRef}>
        <button
          type="button"
          aria-label={`Date Filter: ${dateTooltip}`}
          title={`Date: ${dateTooltip}`}
          aria-expanded={isCalendarOpen}
          onClick={() => {
            setIsCalendarOpen((prev) => !prev);
            setIsEmployeeOpen(false);
          }}
          className={`relative inline-flex h-9 w-9 min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-md)] border transition-colors cursor-pointer sm:min-h-0 sm:min-w-0 ${isCalendarOpen || dateRange !== 'all'
            ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent-text)]'
            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
            }`}
        >
          <Calendar className="h-4 w-4" />
          {dateRange !== 'all' && (
            <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
          )}
        </button>

        {isCalendarOpen && (
          <div className="absolute right-0 top-full z-30 mt-2 w-[320px] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-popover)] sm:w-[360px]">
            {/* Quick Presets */}
            <div className="mb-3">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Quick Range
              </p>
              <div className="flex flex-wrap gap-1.5">
                {DATE_RANGE_OPTIONS.map((opt) => {
                  const active = dateRange === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleSelectPreset(opt.value)}
                      className={`rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${active
                        ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-[var(--border)] pt-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Calendar Date Selection
              </p>

              {/* Month Navigation */}
              <div className="mb-2 flex items-center justify-between">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={handlePrevMonth}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-sm)] p-1 text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] sm:min-h-0 sm:min-w-0 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {viewMonth
                    ? `${MONTH_NAMES[viewMonth.month]} ${viewMonth.year}`
                    : ''}
                </span>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={handleNextMonth}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-sm)] p-1 text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] sm:min-h-0 sm:min-w-0 cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {/* Weekday Headers */}
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-[var(--text-muted)]">
                {WEEKDAY_LABELS.map((day) => (
                  <div key={day} className="py-1">
                    {day}
                  </div>
                ))}
              </div>

              {/* Calendar Grid */}
              <div className="grid grid-cols-7 gap-1 text-center">
                {calendarDays.map((cell, idx) => {
                  if (!cell) {
                    return <div key={`empty-${idx}`} className="h-7" />;
                  }
                  const isCustom = dateRange === 'custom';
                  const start = isCustom ? customDateRange.startDate : '';
                  const end = isCustom ? customDateRange.endDate : '';
                  const isStart = Boolean(start && cell.ymd === start);
                  const isEnd = Boolean(end && cell.ymd === end);
                  const isInRange = Boolean(
                    start && end && cell.ymd > start && cell.ymd < end
                  );

                  return (
                    <button
                      key={cell.ymd}
                      type="button"
                      onClick={() => handleCalendarDayClick(cell.ymd)}
                      className={`h-7 rounded-[var(--radius-sm)] text-xs font-medium transition-colors cursor-pointer ${isStart || isEnd
                        ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                        : isInRange
                          ? 'bg-[var(--accent-tint)] text-[var(--accent-text)]'
                          : 'text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                        }`}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>

              {/* Direct From / To Inputs */}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                    From
                  </label>
                  <input
                    type="date"
                    aria-label="Start date"
                    value={customDateRange.startDate}
                    onChange={(e) =>
                      handleDateInputChange('startDate', e.target.value)
                    }
                    className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] focus:bg-[var(--surface)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                    To
                  </label>
                  <input
                    type="date"
                    aria-label="End date"
                    value={customDateRange.endDate}
                    onChange={(e) =>
                      handleDateInputChange('endDate', e.target.value)
                    }
                    className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] focus:bg-[var(--surface)]"
                  />
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between">
                <span className="text-[11px] text-[var(--text-muted)]">
                  {dateTooltip}
                </span>
                <button
                  type="button"
                  onClick={() => setIsCalendarOpen(false)}
                  className="rounded-[var(--radius-sm)] bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Employee Icon Filter */}
      <div className="relative" ref={employeeRef}>
        <button
          type="button"
          aria-label={`Employee Filter: ${selectedEmployeeName}`}
          title={`Employee: ${selectedEmployeeName}`}
          aria-expanded={isEmployeeOpen}
          onClick={() => {
            setIsEmployeeOpen((prev) => !prev);
            setIsCalendarOpen(false);
          }}
          className={`relative inline-flex h-9 w-9 min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-md)] border transition-colors cursor-pointer sm:min-h-0 sm:min-w-0 ${isEmployeeOpen || employeeId !== 'all'
            ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent-text)]'
            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
            }`}
        >
          <Users className="h-4 w-4" />
          {employeeId !== 'all' && (
            <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
          )}
        </button>

        {isEmployeeOpen && (
          <div className="absolute right-0 top-full z-30 mt-2 w-60 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-[var(--shadow-popover)]">
            <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Filter by Employee
            </p>
            <div className="max-h-60 overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  onEmployeeChange('all');
                  setIsEmployeeOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer ${employeeId === 'all'
                  ? 'bg-[var(--accent-tint)] text-[var(--accent-text)]'
                  : 'text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                  }`}
              >
                <span>
                  All ({accessibleEmployees.length})
                </span>
              </button>
              {accessibleEmployees.map((emp) => (
                <button
                  key={emp.id}
                  type="button"
                  onClick={() => {
                    onEmployeeChange(emp.id);
                    setIsEmployeeOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer ${employeeId === emp.id
                    ? 'bg-[var(--accent-tint)] text-[var(--accent-text)]'
                    : 'text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                    }`}
                >
                  <span className="truncate">{emp.fullName}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Reset Icon Button */}
      {hasCustomFilters && (
        <button
          type="button"
          aria-label="Reset filters"
          title="Reset filters"
          onClick={onReset}
          className="inline-flex h-9 w-9 min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] sm:min-h-0 sm:min-w-0 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
