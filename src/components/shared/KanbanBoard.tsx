'use client';

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeftRight,
  ChevronsRightLeft,
  Loader2,
} from 'lucide-react';

export type KanbanDotColor = 'indigo' | 'green' | 'red' | 'amber' | 'blue' | 'gray';

const DOT_CLASS_MAP: Record<KanbanDotColor, string> = {
  indigo: 'bg-indigo-500',
  green: 'bg-emerald-500',
  red: 'bg-rose-500',
  amber: 'bg-amber-500',
  blue: 'bg-sky-500',
  gray: 'bg-slate-400',
};

const DROP_RING_MAP: Record<KanbanDotColor, string> = {
  indigo: 'ring-2 ring-dashed ring-indigo-400 bg-indigo-50/40',
  green: 'ring-2 ring-dashed ring-emerald-400 bg-emerald-50/40',
  red: 'ring-2 ring-dashed ring-rose-400 bg-rose-50/40',
  amber: 'ring-2 ring-dashed ring-amber-400 bg-amber-50/40',
  blue: 'ring-2 ring-dashed ring-sky-400 bg-sky-50/40',
  gray: 'ring-2 ring-dashed ring-slate-400 bg-slate-50/40',
};

export interface KanbanColumnDef<T extends { id: string }> {
  id: string;
  label: string;
  dotColor: KanbanDotColor;
  count: number;
  totalLabel?: string;
  subtitle?: string;
  defaultCollapsed?: boolean;
  items: T[];
  emptyText?: string;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
}

export interface KanbanBoardProps<T extends { id: string }> {
  ariaLabel: string;
  columns: KanbanColumnDef<T>[];
  renderCard: (
    item: T,
    ctx: { columnId: string; isDragging: boolean }
  ) => React.ReactNode;
  onMove?: (itemId: string, fromColumnId: string, toColumnId: string) => void;
  canDrag?: boolean;
  renderDragPreview?: (item: T) => React.ReactNode;
  toolbarExtra?: React.ReactNode;
  emptyState?: React.ReactNode;
  heightClassName?: string;
}

function DraggableKanbanCard({
  id,
  columnId,
  disabled,
  children,
}: {
  id: string;
  columnId: string;
  disabled: boolean;
  children: (isDragging: boolean) => React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id,
      disabled,
      data: { columnId },
    });

  const style: React.CSSProperties | undefined = transform
    ? {
        transform: CSS.Translate.toString(transform),
        opacity: isDragging ? 0.3 : 1,
        zIndex: isDragging ? 40 : undefined,
      }
    : undefined;

  if (disabled) {
    return <div role="listitem">{children(false)}</div>;
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      role="listitem"
      className="cursor-grab active:cursor-grabbing focus:outline-none"
    >
      {children(isDragging)}
    </div>
  );
}

function KanbanColumnView<T extends { id: string }>({
  column,
  collapsed,
  canDrag,
  isOverTarget,
  isDraggingActive,
  onToggleCollapse,
  renderCard,
}: {
  column: KanbanColumnDef<T>;
  collapsed: boolean;
  canDrag: boolean;
  isOverTarget: boolean;
  isDraggingActive: boolean;
  onToggleCollapse: (columnId: string) => void;
  renderCard: KanbanBoardProps<T>['renderCard'];
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `col:${column.id}`,
    data: { columnId: column.id },
    disabled: !canDrag,
  });

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const { hasMore, isLoadingMore, onLoadMore } = column;

  useEffect(() => {
    if (collapsed || !hasMore || isLoadingMore || !onLoadMore) {
      return;
    }
    const sentinel = sentinelRef.current;
    const root = bodyRef.current;
    if (!sentinel || !root || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          onLoadMore();
        }
      },
      { root, rootMargin: '120px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [collapsed, hasMore, isLoadingMore, onLoadMore]);

  const highlight = (isOver || isOverTarget) && isDraggingActive;
  const remainingCount = Math.max(0, column.count - column.items.length);

  if (collapsed) {
    return (
      <section
        ref={setNodeRef}
        aria-label={`${column.label} (collapsed)`}
        className={`flex h-full w-14 flex-none snap-start flex-col items-center rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/80 py-3 transition-[width,background-color,box-shadow] duration-200 ${
          highlight ? DROP_RING_MAP[column.dotColor] : ''
        }`}
      >
        <button
          type="button"
          aria-expanded={false}
          aria-label={`Expand ${column.label}`}
          onClick={() => onToggleCollapse(column.id)}
          className="flex h-full w-full flex-col items-center justify-between gap-2 cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)]"
        >
          <div className="flex flex-col items-center gap-2">
            <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
            <span
              className={`h-2.5 w-2.5 rounded-full ${DOT_CLASS_MAP[column.dotColor]}`}
            />
            <span className="inline-flex h-5 min-w-[22px] items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-1 text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]">
              {column.count}
            </span>
          </div>

          <span
            className="select-none text-[12px] font-semibold tracking-wide text-[var(--text-primary)] whitespace-nowrap"
            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
          >
            {column.label}
          </span>

          {column.totalLabel ? (
            <span
              title={column.totalLabel}
              className="select-none text-[10px] font-semibold tabular-nums text-[var(--text-muted)] whitespace-nowrap"
              style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
            >
              {column.totalLabel}
            </span>
          ) : (
            <span className="h-2" />
          )}
        </button>
      </section>
    );
  }

  return (
    <section
      ref={setNodeRef}
      aria-label={column.label}
      className={`flex h-full flex-col rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/70 transition-[width,background-color,box-shadow] duration-200 snap-start w-[85vw] sm:w-[280px] lg:flex-1 lg:min-w-[280px] lg:max-w-[360px] flex-none ${
        highlight ? DROP_RING_MAP[column.dotColor] : ''
      }`}
    >
      {/* Sticky Column Header */}
      <div className="shrink-0 border-b border-[var(--border)] bg-[var(--surface)]/80 px-3 py-2.5 rounded-t-xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT_CLASS_MAP[column.dotColor]}`}
            />
            <h3 className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
              {column.label}
            </h3>
            <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]">
              {column.count}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {column.subtitle && (
              <span className="text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
                {column.subtitle}
              </span>
            )}
            <button
              type="button"
              aria-expanded={true}
              aria-label={`Collapse ${column.label}`}
              onClick={() => onToggleCollapse(column.id)}
              className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {column.totalLabel && (
          <p className="mt-1 pl-[18px] text-[12px] font-semibold tabular-nums text-[var(--text-secondary)]">
            {column.totalLabel}
          </p>
        )}
      </div>

      {/* Independently Scrollable Column Body */}
      <div
        ref={bodyRef}
        role="list"
        aria-label={`${column.label} items`}
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2"
      >
        {highlight && (
          <div className="h-10 shrink-0 rounded-lg border-2 border-dashed border-[var(--accent)]/60 bg-[var(--accent-subtle)]/40" />
        )}

        {column.items.length === 0 ? (
          <div className="flex h-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-[var(--border)] px-3 text-center text-[12px] text-[var(--text-muted)]">
            {column.emptyText ?? 'No items'}
          </div>
        ) : (
          column.items.map((item) => (
            <DraggableKanbanCard
              key={item.id}
              id={item.id}
              columnId={column.id}
              disabled={!canDrag}
            >
              {(isDragging) =>
                renderCard(item, { columnId: column.id, isDragging })
              }
            </DraggableKanbanCard>
          ))
        )}

        {column.hasMore && column.onLoadMore && (
          <>
            <div ref={sentinelRef} className="h-1 shrink-0" />
            <button
              type="button"
              disabled={column.isLoadingMore}
              onClick={column.onLoadMore}
              className="mt-1 inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--accent)] hover:bg-[var(--surface-subtle)] disabled:opacity-60 cursor-pointer"
            >
              {column.isLoadingMore && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              {column.isLoadingMore
                ? 'Loading…'
                : `Load more${remainingCount > 0 ? ` (${remainingCount})` : ''}`}
            </button>
          </>
        )}
      </div>
    </section>
  );
}

export function KanbanBoard<T extends { id: string }>({
  ariaLabel,
  columns,
  renderCard,
  onMove,
  canDrag = false,
  renderDragPreview,
  toolbarExtra,
  emptyState,
  heightClassName = 'h-[calc(100dvh-235px)] min-h-[420px]',
}: KanbanBoardProps<T>) {
  const draggableEnabled = Boolean(canDrag && onMove);

  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const [activeDrag, setActiveDrag] = useState<{
    item: T;
    columnId: string;
  } | null>(null);
  const [overColumnId, setOverColumnId] = useState<string | null>(null);
  const autoExpandTimerRef = useRef<number | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [mobileActiveIdx, setMobileActiveIdx] = useState(0);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor)
  );

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    if (columns.length > 0 && el.clientWidth > 0) {
      const approxIdx = Math.min(
        columns.length - 1,
        Math.max(0, Math.round(el.scrollLeft / Math.max(240, el.clientWidth * 0.8)))
      );
      setMobileActiveIdx(approxIdx);
    }
  }, [columns.length]);

  useEffect(() => {
    updateScrollState();
    const el = scrollRef.current;
    if (!el) return;
    const onResize = () => updateScrollState();
    window.addEventListener('resize', onResize);
    el.addEventListener('scroll', updateScrollState, { passive: true });
    return () => {
      window.removeEventListener('resize', onResize);
      el.removeEventListener('scroll', updateScrollState);
    };
  }, [updateScrollState, columns, collapsedMap]);

  const scrollByColumn = (dir: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 316, behavior: 'smooth' });
  };

  const isColumnCollapsed = useCallback(
    (col: KanbanColumnDef<T>) => {
      if (col.id in collapsedMap) return collapsedMap[col.id];
      return Boolean(col.defaultCollapsed);
    },
    [collapsedMap]
  );

  const hasCollapsibleDefaults = useMemo(
    () => columns.some((c) => Boolean(c.defaultCollapsed)),
    [columns]
  );

  const allExpanded = useMemo(
    () => columns.every((c) => !isColumnCollapsed(c)),
    [columns, isColumnCollapsed]
  );

  const toggleColumn = useCallback(
    (columnId: string) => {
      setCollapsedMap((prev) => {
        const col = columns.find((c) => c.id === columnId);
        const current =
          columnId in prev ? prev[columnId] : Boolean(col?.defaultCollapsed);
        return { ...prev, [columnId]: !current };
      });
    },
    [columns]
  );

  const toggleExpandOrCollapseClosed = useCallback(() => {
    const next: Record<string, boolean> = {};
    if (allExpanded) {
      for (const col of columns) {
        next[col.id] = Boolean(col.defaultCollapsed);
      }
    } else {
      for (const col of columns) {
        next[col.id] = false;
      }
    }
    setCollapsedMap(next);
  }, [allExpanded, columns]);

  const clearAutoExpandTimer = useCallback(() => {
    if (autoExpandTimerRef.current !== null) {
      window.clearTimeout(autoExpandTimerRef.current);
      autoExpandTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearAutoExpandTimer(), [clearAutoExpandTimer]);

  const itemLookup = useMemo(() => {
    const map = new Map<string, { item: T; columnId: string }>();
    for (const col of columns) {
      for (const item of col.items) {
        map.set(item.id, { item, columnId: col.id });
      }
    }
    return map;
  }, [columns]);

  const resolveColumnIdFromOver = (
    overId: string | number | undefined
  ): string | null => {
    if (!overId) return null;
    const raw = String(overId);
    if (raw.startsWith('col:')) return raw.slice(4);
    return itemLookup.get(raw)?.columnId ?? null;
  };

  const handleDragStart = (event: DragStartEvent) => {
    const found = itemLookup.get(String(event.active.id));
    if (found) setActiveDrag(found);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const targetColId = resolveColumnIdFromOver(event.over?.id);
    if (targetColId !== overColumnId) {
      setOverColumnId(targetColId);
      clearAutoExpandTimer();
      if (targetColId) {
        const targetCol = columns.find((c) => c.id === targetColId);
        if (targetCol && isColumnCollapsed(targetCol)) {
          autoExpandTimerRef.current = window.setTimeout(() => {
            setCollapsedMap((prev) => ({ ...prev, [targetColId]: false }));
          }, 600);
        }
      }
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    clearAutoExpandTimer();
    const draggedId = String(event.active.id);
    const fromColId =
      activeDrag?.columnId ?? itemLookup.get(draggedId)?.columnId ?? null;
    const toColId = resolveColumnIdFromOver(event.over?.id);
    setActiveDrag(null);
    setOverColumnId(null);

    if (onMove && fromColId && toColId && fromColId !== toColId) {
      onMove(draggedId, fromColId, toColId);
    }
  };

  if (emptyState) {
    return <>{emptyState}</>;
  }

  const activeMobileCol = columns[mobileActiveIdx] ?? columns[0];

  const boardContent = (
    <div
      role="region"
      aria-label={ariaLabel}
      className="flex flex-col gap-2"
    >
      {/* Compact toolbar */}
      {(hasCollapsibleDefaults || toolbarExtra || columns.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
            {activeMobileCol && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 font-medium sm:hidden">
                <span
                  className={`h-2 w-2 rounded-full ${DOT_CLASS_MAP[activeMobileCol.dotColor]}`}
                />
                {activeMobileCol.label} {mobileActiveIdx + 1}/{columns.length}
              </span>
            )}
            {toolbarExtra}
          </div>

          <div className="flex items-center gap-1.5">
            {hasCollapsibleDefaults && (
              <button
                type="button"
                onClick={toggleExpandOrCollapseClosed}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {allExpanded ? (
                  <>
                    <ChevronsRightLeft className="h-3.5 w-3.5" />
                    Collapse closed
                  </>
                ) : (
                  <>
                    <ChevronsLeftRight className="h-3.5 w-3.5" />
                    Expand all
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Fixed-height horizontal scroll container */}
      <div className="relative min-w-0">
        {canScrollLeft && (
          <>
            <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-[var(--bg)] to-transparent" />
            <button
              type="button"
              aria-label="Scroll board left"
              onClick={() => scrollByColumn(-1)}
              className="hidden md:inline-flex absolute left-1.5 top-1/2 z-20 h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] shadow-md hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </>
        )}

        {canScrollRight && (
          <>
            <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-[var(--bg)] to-transparent" />
            <button
              type="button"
              aria-label="Scroll board right"
              onClick={() => scrollByColumn(1)}
              className="hidden md:inline-flex absolute right-1.5 top-1/2 z-20 h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] shadow-md hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </>
        )}

        <div
          ref={scrollRef}
          className={`flex gap-4 overflow-x-auto overflow-y-hidden pb-2 snap-x snap-proximity ${heightClassName}`}
        >
          {columns.map((column) => (
            <KanbanColumnView
              key={column.id}
              column={column}
              collapsed={isColumnCollapsed(column)}
              canDrag={draggableEnabled}
              isOverTarget={overColumnId === column.id}
              isDraggingActive={Boolean(activeDrag)}
              onToggleCollapse={toggleColumn}
              renderCard={renderCard}
            />
          ))}
        </div>
      </div>
    </div>
  );

  if (!draggableEnabled) {
    return boardContent;
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={() => {
        clearAutoExpandTimer();
        setActiveDrag(null);
        setOverColumnId(null);
      }}
    >
      {boardContent}
      <DragOverlay>
        {activeDrag ? (
          <div className="w-[280px] rotate-1 shadow-xl">
            {renderDragPreview
              ? renderDragPreview(activeDrag.item)
              : renderCard(activeDrag.item, {
                  columnId: activeDrag.columnId,
                  isDragging: true,
                })}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

export function KanbanBoardSkeleton({
  columns = 4,
  heightClassName = 'h-[calc(100dvh-235px)] min-h-[420px]',
}: {
  columns?: number;
  heightClassName?: string;
}) {
  return (
    <div className={`flex gap-4 overflow-x-auto overflow-y-hidden pb-2 ${heightClassName}`}>
      {Array.from({ length: columns }).map((_, idx) => (
        <div
          key={idx}
          className="flex h-full w-[280px] flex-none flex-col rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/70 lg:flex-1 lg:min-w-[280px] lg:max-w-[360px]"
        >
          <div className="border-b border-[var(--border)] px-3 py-3">
            <div className="h-4 w-28 animate-pulse rounded bg-[var(--surface)]" />
            <div className="mt-2 h-3 w-16 animate-pulse rounded bg-[var(--surface)]" />
          </div>
          <div className="flex flex-1 flex-col gap-2 p-2">
            {[1, 2, 3].map((card) => (
              <div
                key={card}
                className="h-[86px] animate-pulse rounded-lg border border-[var(--border)] bg-[var(--surface)]"
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
