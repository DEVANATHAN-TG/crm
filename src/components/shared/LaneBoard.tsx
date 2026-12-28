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
  closestCenter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Loader2 } from 'lucide-react';

export type LaneDotColor = 'indigo' | 'green' | 'red' | 'amber' | 'blue' | 'gray';

const DOT_CLASS_MAP: Record<LaneDotColor, string> = {
  indigo: 'bg-indigo-500',
  green: 'bg-emerald-500',
  red: 'bg-rose-500',
  amber: 'bg-amber-500',
  blue: 'bg-sky-500',
  gray: 'bg-slate-400',
};

const BORDER_HIGHLIGHT_MAP: Record<LaneDotColor, string> = {
  indigo: 'border-indigo-400/70 bg-indigo-50/40',
  green: 'border-emerald-400/70 bg-emerald-50/40',
  red: 'border-rose-400/70 bg-rose-50/40',
  amber: 'border-amber-400/70 bg-amber-50/40',
  blue: 'border-sky-400/70 bg-sky-50/40',
  gray: 'border-slate-400/70 bg-slate-50/40',
};

export interface LaneDefinition<T extends { id: string }> {
  id: string;
  label: string;
  dotColor: LaneDotColor;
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

export interface LaneBoardProps<T extends { id: string }> {
  lanes: LaneDefinition<T>[];
  renderCard: (
    item: T,
    ctx: { laneId: string; isDragging: boolean }
  ) => React.ReactNode;
  onMove?: (itemId: string, fromLaneId: string, toLaneId: string) => void;
  canDrag?: boolean;
  renderDragPreview?: (item: T) => React.ReactNode;
  showJumpChips?: boolean;
  toolbarExtra?: React.ReactNode;
  emptyState?: React.ReactNode;
}

function DraggableLaneCard({
  id,
  laneId,
  disabled,
  children,
}: {
  id: string;
  laneId: string;
  disabled: boolean;
  children: (isDragging: boolean) => React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id,
      disabled,
      data: { laneId },
    });

  const style: React.CSSProperties | undefined = transform
    ? {
        transform: CSS.Translate.toString(transform),
        opacity: isDragging ? 0.35 : 1,
        zIndex: isDragging ? 40 : undefined,
      }
    : undefined;

  if (disabled) {
    return <div>{children(false)}</div>;
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className="cursor-grab active:cursor-grabbing focus:outline-none"
    >
      {children(isDragging)}
    </div>
  );
}

function LaneRow<T extends { id: string }>({
  lane,
  collapsed,
  expandedRows,
  canDrag,
  isOverTarget,
  onToggleCollapse,
  onToggleExpandRows,
  renderCard,
}: {
  lane: LaneDefinition<T>;
  collapsed: boolean;
  expandedRows: boolean;
  canDrag: boolean;
  isOverTarget: boolean;
  onToggleCollapse: (laneId: string) => void;
  onToggleExpandRows: (laneId: string) => void;
  renderCard: LaneBoardProps<T>['renderCard'];
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `lane:${lane.id}`,
    data: { laneId: lane.id },
    disabled: !canDrag,
  });

  const gridRef = useRef<HTMLDivElement | null>(null);
  const [colsPerRow, setColsPerRow] = useState(3);

  useEffect(() => {
    const el = gridRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateCols = (width: number) => {
      // minmax(260px, 1fr) with gap 12px
      const count = Math.max(1, Math.floor((width + 12) / 272));
      setColsPerRow(count);
    };
    updateCols(el.clientWidth);
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateCols(entry.contentRect.width);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [collapsed]);

  const maxInitialCards = Math.max(1, colsPerRow * 2);
  const visibleItems = expandedRows
    ? lane.items
    : lane.items.slice(0, maxInitialCards);
  const hiddenLoadedCount = Math.max(0, lane.items.length - visibleItems.length);
  const remainingServerCount = Math.max(0, lane.count - lane.items.length);
  const highlight = isOver || isOverTarget;

  return (
    <section
      id={`lane-section-${lane.id}`}
      ref={setNodeRef}
      aria-label={lane.label}
      className={`scroll-mt-24 rounded-xl border transition-colors ${
        highlight
          ? BORDER_HIGHLIGHT_MAP[lane.dotColor]
          : 'border-[var(--border)] bg-[var(--surface)]'
      }`}
    >
      <div className="flex flex-col md:flex-row">
        {/* Left rail (becomes top header row on < md) */}
        <div
          className={`flex shrink-0 flex-row items-center justify-between gap-2 px-4 py-3 md:w-[216px] md:flex-col md:items-stretch md:justify-start md:border-r md:border-b-0 ${
            collapsed ? 'border-b-0' : 'border-b'
          } border-[var(--border)] md:sticky md:top-20 md:self-start`}
        >
          <button
            type="button"
            aria-expanded={!collapsed}
            onClick={() => onToggleCollapse(lane.id)}
            className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] md:flex-none"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            )}
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT_CLASS_MAP[lane.dotColor]}`}
            />
            <span className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
              {lane.label}
            </span>
            <span className="ml-auto inline-flex h-5 min-w-[22px] shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]">
              {lane.count}
            </span>
          </button>

          {(lane.totalLabel || lane.subtitle) && (
            <div className="flex shrink-0 items-center gap-2 md:mt-2 md:flex-col md:items-start md:gap-0.5 md:pl-6">
              {lane.totalLabel && (
                <span className="text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
                  {lane.totalLabel}
                </span>
              )}
              {lane.subtitle && (
                <span className="text-[11px] text-[var(--text-muted)]">
                  {lane.subtitle}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Right side cards grid */}
        {!collapsed && (
          <div className="min-w-0 flex-1 p-3">
            {lane.items.length === 0 ? (
              <div className="flex h-11 items-center justify-center rounded-lg border border-dashed border-[var(--border)] px-3 text-[12px] text-[var(--text-muted)]">
                {lane.emptyText ?? 'No items in this lane'}
              </div>
            ) : (
              <>
                <div
                  ref={gridRef}
                  className="grid gap-3"
                  style={{
                    gridTemplateColumns:
                      'repeat(auto-fill, minmax(min(100%, 260px), 1fr))',
                  }}
                >
                  {visibleItems.map((item) => (
                    <DraggableLaneCard
                      key={item.id}
                      id={item.id}
                      laneId={lane.id}
                      disabled={!canDrag}
                    >
                      {(isDragging) =>
                        renderCard(item, { laneId: lane.id, isDragging })
                      }
                    </DraggableLaneCard>
                  ))}
                </div>

                {(hiddenLoadedCount > 0 ||
                  expandedRows ||
                  (lane.hasMore && lane.onLoadMore)) && (
                  <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[var(--border)] pt-2.5 text-[12px]">
                    {!expandedRows && hiddenLoadedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onToggleExpandRows(lane.id)}
                        className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        Show {hiddenLoadedCount} more
                      </button>
                    )}

                    {expandedRows && lane.items.length > maxInitialCards && (
                      <button
                        type="button"
                        onClick={() => onToggleExpandRows(lane.id)}
                        className="font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline cursor-pointer"
                      >
                        Show less
                      </button>
                    )}

                    {lane.hasMore && lane.onLoadMore && (
                      <button
                        type="button"
                        disabled={lane.isLoadingMore}
                        onClick={() => {
                          if (!expandedRows) onToggleExpandRows(lane.id);
                          lane.onLoadMore?.();
                        }}
                        className="inline-flex items-center gap-1.5 font-medium text-[var(--accent)] hover:underline disabled:opacity-60 cursor-pointer"
                      >
                        {lane.isLoadingMore && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        {lane.isLoadingMore
                          ? 'Loading…'
                          : `Load more${
                              remainingServerCount > 0
                                ? ` (${remainingServerCount} left)`
                                : ''
                            }`}
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export function LaneBoard<T extends { id: string }>({
  lanes,
  renderCard,
  onMove,
  canDrag = false,
  renderDragPreview,
  showJumpChips = true,
  toolbarExtra,
  emptyState,
}: LaneBoardProps<T>) {
  const draggableEnabled = Boolean(canDrag && onMove);

  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const [expandedRowsMap, setExpandedRowsMap] = useState<Record<string, boolean>>(
    {}
  );
  const [activeDrag, setActiveDrag] = useState<{
    item: T;
    laneId: string;
  } | null>(null);
  const [overLaneId, setOverLaneId] = useState<string | null>(null);
  const autoExpandTimerRef = useRef<number | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor)
  );

  const isLaneCollapsed = useCallback(
    (lane: LaneDefinition<T>) => {
      if (lane.id in collapsedMap) return collapsedMap[lane.id];
      return Boolean(lane.defaultCollapsed);
    },
    [collapsedMap]
  );

  const allCollapsed = useMemo(
    () => lanes.length > 0 && lanes.every((l) => isLaneCollapsed(l)),
    [lanes, isLaneCollapsed]
  );

  const toggleLane = useCallback(
    (laneId: string) => {
      setCollapsedMap((prev) => {
        const lane = lanes.find((l) => l.id === laneId);
        const current =
          laneId in prev ? prev[laneId] : Boolean(lane?.defaultCollapsed);
        return { ...prev, [laneId]: !current };
      });
    },
    [lanes]
  );

  const toggleAll = useCallback(() => {
    const nextCollapsed = !allCollapsed;
    const next: Record<string, boolean> = {};
    for (const lane of lanes) {
      next[lane.id] = nextCollapsed;
    }
    setCollapsedMap(next);
  }, [allCollapsed, lanes]);

  const toggleExpandRows = useCallback((laneId: string) => {
    setExpandedRowsMap((prev) => ({ ...prev, [laneId]: !prev[laneId] }));
  }, []);

  const clearAutoExpandTimer = useCallback(() => {
    if (autoExpandTimerRef.current !== null) {
      window.clearTimeout(autoExpandTimerRef.current);
      autoExpandTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearAutoExpandTimer(), [clearAutoExpandTimer]);

  const itemLookup = useMemo(() => {
    const map = new Map<string, { item: T; laneId: string }>();
    for (const lane of lanes) {
      for (const item of lane.items) {
        map.set(item.id, { item, laneId: lane.id });
      }
    }
    return map;
  }, [lanes]);

  const resolveLaneIdFromOver = (overId: string | number | undefined): string | null => {
    if (!overId) return null;
    const raw = String(overId);
    if (raw.startsWith('lane:')) return raw.slice(5);
    return itemLookup.get(raw)?.laneId ?? null;
  };

  const handleDragStart = (event: DragStartEvent) => {
    const found = itemLookup.get(String(event.active.id));
    if (found) setActiveDrag(found);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const targetLaneId = resolveLaneIdFromOver(event.over?.id);
    if (targetLaneId !== overLaneId) {
      setOverLaneId(targetLaneId);
      clearAutoExpandTimer();
      if (targetLaneId) {
        const targetLane = lanes.find((l) => l.id === targetLaneId);
        if (targetLane && isLaneCollapsed(targetLane)) {
          autoExpandTimerRef.current = window.setTimeout(() => {
            setCollapsedMap((prev) => ({ ...prev, [targetLaneId]: false }));
          }, 600);
        }
      }
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    clearAutoExpandTimer();
    const draggedId = String(event.active.id);
    const fromLaneId =
      activeDrag?.laneId ?? itemLookup.get(draggedId)?.laneId ?? null;
    const toLaneId = resolveLaneIdFromOver(event.over?.id);
    setActiveDrag(null);
    setOverLaneId(null);

    if (onMove && fromLaneId && toLaneId && fromLaneId !== toLaneId) {
      onMove(draggedId, fromLaneId, toLaneId);
    }
  };

  const scrollToLane = (laneId: string) => {
    const el = document.getElementById(`lane-section-${laneId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  if (emptyState) {
    return <>{emptyState}</>;
  }

  const content = (
    <div className="space-y-3">
      {(showJumpChips || toolbarExtra) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
          {showJumpChips ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {lanes.map((lane) => (
                <button
                  key={lane.id}
                  type="button"
                  onClick={() => scrollToLane(lane.id)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)]/50 hover:bg-[var(--surface)] cursor-pointer"
                >
                  <span
                    className={`h-2 w-2 rounded-full ${DOT_CLASS_MAP[lane.dotColor]}`}
                  />
                  <span>{lane.label}</span>
                  <span className="tabular-nums text-[var(--text-muted)]">
                    {lane.count}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            {toolbarExtra}
            <button
              type="button"
              onClick={toggleAll}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {allCollapsed ? (
                <>
                  <ChevronsUpDown className="h-3.5 w-3.5" />
                  Expand all
                </>
              ) : (
                <>
                  <ChevronsDownUp className="h-3.5 w-3.5" />
                  Collapse all
                </>
              )}
            </button>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {lanes.map((lane) => (
          <LaneRow
            key={lane.id}
            lane={lane}
            collapsed={isLaneCollapsed(lane)}
            expandedRows={Boolean(expandedRowsMap[lane.id])}
            canDrag={draggableEnabled}
            isOverTarget={overLaneId === lane.id}
            onToggleCollapse={toggleLane}
            onToggleExpandRows={toggleExpandRows}
            renderCard={renderCard}
          />
        ))}
      </div>
    </div>
  );

  if (!draggableEnabled) {
    return content;
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={() => {
        clearAutoExpandTimer();
        setActiveDrag(null);
        setOverLaneId(null);
      }}
    >
      {content}
      <DragOverlay>
        {activeDrag ? (
          <div className="w-[280px] rotate-1 shadow-xl">
            {renderDragPreview
              ? renderDragPreview(activeDrag.item)
              : renderCard(activeDrag.item, {
                  laneId: activeDrag.laneId,
                  isDragging: true,
                })}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

export function LaneBoardSkeleton({ lanes = 3 }: { lanes?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: lanes }).map((_, idx) => (
        <div
          key={idx}
          className="flex flex-col rounded-xl border border-[var(--border)] bg-[var(--surface)] md:flex-row"
        >
          <div className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-3 md:w-[216px] md:flex-col md:items-start md:border-b-0 md:border-r">
            <div className="h-4 w-28 animate-pulse rounded bg-[var(--surface-subtle)]" />
            <div className="h-3.5 w-16 animate-pulse rounded bg-[var(--surface-subtle)]" />
          </div>
          <div
            className="grid flex-1 gap-3 p-3"
            style={{
              gridTemplateColumns:
                'repeat(auto-fill, minmax(min(100%, 260px), 1fr))',
            }}
          >
            {[1, 2, 3, 4].map((card) => (
              <div
                key={card}
                className="h-[88px] animate-pulse rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]"
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
