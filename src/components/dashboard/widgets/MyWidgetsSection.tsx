'use client';

import React, { useMemo, useState } from 'react';
import { useAppSelector } from '@/store/hooks';
import { selectCurrentPermissions, selectCurrentUser } from '@/store/rbac';
import {
  ENABLE_DASHBOARD_WIDGETS,
  type DashboardWidgetId,
  type SavedDashboardWidget,
  type WidgetDataContext,
  type WidgetPeriod,
} from './types';
import { getWidgetDefinition } from './widgetRegistry';
import { WidgetCard } from './WidgetCard';
import { NumberWidgetContent } from './NumberWidgetContent';
import { DonutWidgetChart } from './charts/DonutWidgetChart';
import { BarWidgetChart } from './charts/BarWidgetChart';
import { LineWidgetChart } from './charts/LineWidgetChart';
import { HorizontalBarWidgetChart } from './charts/HorizontalBarWidgetChart';
import { StackedBarWidgetChart } from './charts/StackedBarWidgetChart';

interface MyWidgetsSectionProps {
  widgets: SavedDashboardWidget[];
  newlyAddedId: DashboardWidgetId | null;
  nowMs: number | null;
  onMove: (id: DashboardWidgetId, direction: 'up' | 'down') => void;
  onRemove: (id: DashboardWidgetId) => void;
  onPeriodChange: (id: DashboardWidgetId, period: WidgetPeriod) => void;
}

function SingleWidgetItem({
  saved,
  index,
  total,
  ctx,
  isNewlyAdded,
  onMove,
  onRemove,
  onPeriodChange,
}: {
  saved: SavedDashboardWidget;
  index: number;
  total: number;
  ctx: WidgetDataContext;
  isNewlyAdded: boolean;
  onMove: (id: DashboardWidgetId, direction: 'up' | 'down') => void;
  onRemove: (id: DashboardWidgetId) => void;
  onPeriodChange: (id: DashboardWidgetId, period: WidgetPeriod) => void;
}) {
  const [retrySeed, setRetrySeed] = useState(0);
  const def = getWidgetDefinition(saved.id);

  const period: WidgetPeriod =
    saved.period ?? def?.defaultPeriod ?? '30d';

  const result = useMemo(() => {
    void retrySeed;
    if (!def) {
      return { error: 'Widget definition not found.' as string | null };
    }
    try {
      if (def.category === 'number' && def.computeNumber) {
        const numberData = def.computeNumber(ctx);
        return { numberData, error: null };
      }
      if (def.category === 'graph' && def.computeGraph) {
        const graphData = def.computeGraph(ctx, period);
        return { graphData, error: null };
      }
      return { error: 'Widget renderer unavailable.' };
    } catch {
      return { error: 'Failed to load widget data.' };
    }
  }, [ctx, def, period, retrySeed]);

  if (!def) return null;

  const isEmpty =
    def.category === 'number'
      ? Boolean(result.numberData?.isEmpty)
      : !result.graphData || result.graphData.points.length === 0;

  return (
    <WidgetCard
      id={def.id}
      title={def.title}
      category={def.category}
      period={def.category === 'graph' ? period : undefined}
      onPeriodChange={
        def.category === 'graph'
          ? (nextPeriod) => onPeriodChange(def.id, nextPeriod)
          : undefined
      }
      canMoveUp={index > 0}
      canMoveDown={index < total - 1}
      onMoveUp={() => onMove(def.id, 'up')}
      onMoveDown={() => onMove(def.id, 'down')}
      onRemove={() => onRemove(def.id)}
      isLoading={ctx.nowMs === null}
      isEmpty={isEmpty}
      error={result.error}
      onRetry={() => setRetrySeed((s) => s + 1)}
      isNewlyAdded={isNewlyAdded}
    >
      {def.category === 'number' && result.numberData && (
        <NumberWidgetContent data={result.numberData} />
      )}

      {def.category === 'graph' && result.graphData && (
        <>
          {def.chartType === 'donut' && (
            <DonutWidgetChart
              title={def.title}
              data={result.graphData}
              currencyCode={ctx.currencyCode}
            />
          )}
          {def.chartType === 'bar' && (
            <BarWidgetChart
              title={def.title}
              data={result.graphData}
              currencyCode={ctx.currencyCode}
            />
          )}
          {def.chartType === 'line' && (
            <LineWidgetChart
              title={def.title}
              data={result.graphData}
              currencyCode={ctx.currencyCode}
            />
          )}
          {def.chartType === 'horizontalBar' && (
            <HorizontalBarWidgetChart
              title={def.title}
              data={result.graphData}
              currencyCode={ctx.currencyCode}
            />
          )}
          {def.chartType === 'stackedBar' && (
            <StackedBarWidgetChart
              title={def.title}
              data={result.graphData}
              currencyCode={ctx.currencyCode}
            />
          )}
        </>
      )}
    </WidgetCard>
  );
}

export function MyWidgetsSection({
  widgets,
  newlyAddedId,
  nowMs,
  onMove,
  onRemove,
  onPeriodChange,
}: MyWidgetsSectionProps) {
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const employees = useAppSelector((s) => s.employees.employees);
  const reportingHierarchy = useAppSelector(
    (s) => s.employees.reportingHierarchy
  );
  const leads = useAppSelector((s) => s.crm.leads);
  const deals = useAppSelector((s) => s.crm.deals);
  const tasks = useAppSelector((s) => s.crm.tasks);
  const pipelines = useAppSelector((s) => s.crm.pipelines);

  const permittedWidgets = useMemo(
    () =>
      widgets.filter((w) => {
        const def = getWidgetDefinition(w.id);
        return def ? def.canAccess(permissions) : false;
      }),
    [permissions, widgets]
  );

  const ctx = useMemo<WidgetDataContext>(
    () => ({
      currentUserId: currentUser.id,
      permissions,
      employees,
      reportingHierarchy,
      leads,
      deals,
      tasks,
      pipelines,
      currencyCode: workspace.currencyCode || 'INR',
      nowMs,
    }),
    [
      currentUser.id,
      deals,
      employees,
      leads,
      nowMs,
      permissions,
      pipelines,
      reportingHierarchy,
      tasks,
      workspace.currencyCode,
    ]
  );

  if (!ENABLE_DASHBOARD_WIDGETS || permittedWidgets.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="my-widgets-heading" className="space-y-4 pt-2">
      <h2
        id="my-widgets-heading"
        className="text-sm font-semibold text-[var(--text-primary)]"
      >
        My widgets
      </h2>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
        {permittedWidgets.map((saved, index) => (
          <SingleWidgetItem
            key={saved.id}
            saved={saved}
            index={index}
            total={permittedWidgets.length}
            ctx={ctx}
            isNewlyAdded={newlyAddedId === saved.id}
            onMove={onMove}
            onRemove={onRemove}
            onPeriodChange={onPeriodChange}
          />
        ))}
      </div>
    </section>
  );
}
