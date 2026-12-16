'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { CustomDateRange } from '@/components/dashboard/dashboardFilters';
import { REPORT_DATE_OPTIONS, ReportDatePreset } from './reportHelpers';

interface ReportCalendarMenuProps {
  dateRange: ReportDatePreset;
  onDateRangeChange: (range: ReportDatePreset) => void;
  customDateRange: CustomDateRange;
  onCustomDateRangeChange: (range: CustomDateRange) => void;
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

export function ReportCalendarMenu({
  dateRange,
  onDateRangeChange,
  customDateRange,
  onCustomDateRangeChange,
}: ReportCalendarMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState<{
    year: number;
    month: number;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const now = new Date();
      setViewMonth({ year: now.getFullYear(), month: now.getMonth() });
    });
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const buttonLabel = useMemo(() => {
    if (dateRange !== 'custom') {
      return (
        REPORT_DATE_OPTIONS.find((opt) => opt.value === dateRange)?.label ??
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

  const handleSelectPreset = (preset: Exclude<ReportDatePreset, 'custom'>) => {
    onDateRangeChange(preset);
    setIsOpen(false);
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
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        aria-label="Report date range"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`inline-flex items-center gap-2 rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-xs font-medium transition-colors focus:outline-none cursor-pointer ${
          isOpen || dateRange !== 'all'
            ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent)]'
            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
        }`}
      >
        <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" />
        <span>{buttonLabel}</span>
        <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
      </button>

      {isOpen && (
        <div className="absolute left-0 top-full z-30 mt-2 w-[320px] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-popover)] sm:w-[360px]">
          {/* Quick Presets */}
          <div className="mb-3">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Quick Range
            </p>
            <div className="flex flex-wrap gap-1.5">
              {REPORT_DATE_OPTIONS.map((opt) => {
                const active = dateRange === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSelectPreset(opt.value)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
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
                    className={`h-7 rounded-md text-xs font-medium transition-colors ${
                      isStart || isEnd
                        ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                        : isInRange
                          ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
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
                Click 1 date for a day, 2 for range
              </span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-[var(--radius-sm)] bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
