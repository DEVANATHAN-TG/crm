'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import { selectCurrentPermissions } from '@/store/rbac';
import {
  DashboardWidgetId,
  ENABLE_DASHBOARD_WIDGETS,
} from './types';
import { WIDGET_REGISTRY } from './widgetRegistry';
import { WidgetPicker } from './WidgetPicker';

interface AddWidgetButtonProps {
  addedWidgetIds: Set<DashboardWidgetId>;
  onAdd: (id: DashboardWidgetId) => void;
  onRemove: (id: DashboardWidgetId) => void;
}

export function AddWidgetButton({
  addedWidgetIds,
  onAdd,
  onRemove,
}: AddWidgetButtonProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const permissions = useAppSelector(selectCurrentPermissions);

  const availableWidgets = useMemo(
    () => WIDGET_REGISTRY.filter((w) => w.canAccess(permissions)),
    [permissions]
  );

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (!ENABLE_DASHBOARD_WIDGETS) return null;

  return (
    <div className="relative" ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        aria-label="Add widget"
        title="Add widget"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((prev) => !prev)}
        className={`relative inline-flex h-9 w-9 min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-md)] border transition-colors cursor-pointer sm:min-h-0 sm:min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1 ${
          open
            ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent-text)]'
            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
        }`}
      >
        <Plus className="h-4 w-4" />
      </button>

      <WidgetPicker
        open={open}
        onClose={() => {
          setOpen(false);
          buttonRef.current?.focus();
        }}
        availableWidgets={availableWidgets}
        addedWidgetIds={addedWidgetIds}
        onAdd={onAdd}
        onRemove={onRemove}
      />
    </div>
  );
}
