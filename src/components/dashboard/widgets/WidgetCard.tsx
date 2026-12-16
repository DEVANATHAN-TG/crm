'use client';

import React, { Component, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  MoreHorizontal,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/Skeleton';
import type { DashboardWidgetCategory, WidgetPeriod } from './types';

interface WidgetErrorBoundaryProps {
  onRetry: () => void;
  children: React.ReactNode;
}

interface WidgetErrorBoundaryState {
  hasError: boolean;
}

class WidgetErrorBoundary extends Component<
  WidgetErrorBoundaryProps,
  WidgetErrorBoundaryState
> {
  state: WidgetErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): WidgetErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
          <AlertCircle className="h-5 w-5 text-[var(--status-lost)]" />
          <p className="text-xs text-[var(--text-secondary)]">
            Unable to display this widget.
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onRetry();
            }}
            className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const PERIOD_OPTIONS: Array<{ value: WidgetPeriod; label: string }> = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '6m', label: '6 months' },
];

interface WidgetCardProps {
  id: string;
  title: string;
  category: DashboardWidgetCategory;
  period?: WidgetPeriod;
  onPeriodChange?: (period: WidgetPeriod) => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
  isLoading?: boolean;
  isEmpty?: boolean;
  error?: string | null;
  onRetry?: () => void;
  isNewlyAdded?: boolean;
  children: React.ReactNode;
}

export function WidgetCard({
  id,
  title,
  category,
  period,
  onPeriodChange,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onRemove,
  isLoading = false,
  isEmpty = false,
  error = null,
  onRetry,
  isNewlyAdded = false,
  children,
}: WidgetCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const spanClass =
    category === 'graph' ? 'col-span-1 md:col-span-2' : 'col-span-1';

  return (
    <section
      id={`dashboard-widget-${id}`}
      data-widget-id={id}
      className={`${spanClass} flex flex-col rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] ${
        isNewlyAdded
          ? 'animate-[widget-enter_200ms_var(--ease-out)] motion-reduce:animate-none'
          : ''
      }`}
    >
      <style>{`
        @keyframes widget-enter {
          from {
            opacity: 0;
            transform: translateY(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>

      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-3.5">
        <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
          {title}
        </h3>

        <div className="flex shrink-0 items-center gap-1.5">
          {category === 'graph' && period && onPeriodChange && (
            <select
              aria-label={`${title} period`}
              value={period}
              onChange={(e) => onPeriodChange(e.target.value as WidgetPeriod)}
              className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] outline-none transition-colors hover:text-[var(--text-primary)] focus:border-[var(--accent)] cursor-pointer"
            >
              {PERIOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              aria-label={`Widget actions for ${title}`}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] cursor-pointer"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full z-20 mt-1 w-40 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-1 shadow-[var(--shadow-popover)]"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={!canMoveUp}
                  onClick={() => {
                    onMoveUp();
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  <ArrowUp className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  Move up
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={!canMoveDown}
                  onClick={() => {
                    onMoveDown();
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  <ArrowDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  Move down
                </button>
                <div className="my-1 border-t border-[var(--border)]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onRemove();
                  }}
                  className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left text-xs font-medium text-[var(--status-lost)] transition-colors hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 p-5" key={retryCount}>
        <WidgetErrorBoundary
          onRetry={() => {
            setRetryCount((c) => c + 1);
            onRetry?.();
          }}
        >
          {isLoading ? (
            category === 'number' ? (
              <div className="space-y-3">
                <Skeleton className="h-7 w-28" />
                <Skeleton className="h-3.5 w-36" />
              </div>
            ) : (
              <div className="space-y-3">
                <Skeleton className="h-52 w-full" />
              </div>
            )
          ) : error ? (
            <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
              <AlertCircle className="h-5 w-5 text-[var(--status-lost)]" />
              <p className="text-xs text-[var(--text-secondary)]">{error}</p>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Retry
                </button>
              )}
            </div>
          ) : isEmpty ? (
            <div className="flex items-center justify-center py-10 text-center">
              <p className="text-xs text-[var(--text-muted)]">
                No data for this period
              </p>
            </div>
          ) : (
            children
          )}
        </WidgetErrorBoundary>
      </div>
    </section>
  );
}
