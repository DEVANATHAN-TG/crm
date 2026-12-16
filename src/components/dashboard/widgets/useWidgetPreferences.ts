'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  SavedDashboardWidgetPreference,
  setEmployeeDashboardWidgets,
} from '@/store/slices/uiSlice';
import {
  DashboardWidgetId,
  ENABLE_DASHBOARD_WIDGETS,
  SavedDashboardWidget,
  WidgetPeriod,
} from './types';
import { WIDGET_REGISTRY_MAP } from './widgetRegistry';

const STORAGE_PREFIX = 'crm.dashboard.widgets.v1.';

function isValidWidgetId(id: string): id is DashboardWidgetId {
  return id in WIDGET_REGISTRY_MAP;
}

function readFromStorage(userId: string): SavedDashboardWidget[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: SavedDashboardWidget[] = [];
    for (const item of parsed) {
      if (
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        isValidWidgetId(item.id) &&
        !seen.has(item.id)
      ) {
        seen.add(item.id);
        const period: WidgetPeriod | undefined =
          item.period === '7d' || item.period === '30d' || item.period === '6m'
            ? item.period
            : undefined;
        result.push({ id: item.id, period });
      }
    }
    return result;
  } catch {
    return [];
  }
}

function writeToStorage(userId: string, widgets: SavedDashboardWidget[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (widgets.length === 0) {
      window.localStorage.removeItem(`${STORAGE_PREFIX}${userId}`);
    } else {
      window.localStorage.setItem(
        `${STORAGE_PREFIX}${userId}`,
        JSON.stringify(widgets)
      );
    }
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function useWidgetPreferences(userId: string) {
  const dispatch = useAppDispatch();
  const storeWidgets = useAppSelector(
    (s) => s.ui.dashboardWidgets[userId]
  );

  // Hydrate Redux store from localStorage on mount or user switch if not yet loaded
  useEffect(() => {
    if (!ENABLE_DASHBOARD_WIDGETS || !userId) return;
    if (storeWidgets !== undefined) return;
    const saved = readFromStorage(userId);
    if (saved.length > 0) {
      dispatch(
        setEmployeeDashboardWidgets({
          employeeId: userId,
          widgets: saved,
        })
      );
    }
  }, [dispatch, storeWidgets, userId]);

  const widgets: SavedDashboardWidget[] = useMemo(() => {
    if (!ENABLE_DASHBOARD_WIDGETS || !storeWidgets) return [];
    return storeWidgets.filter((w): w is SavedDashboardWidget =>
      isValidWidgetId(w.id)
    );
  }, [storeWidgets]);

  const commitWidgets = useCallback(
    (next: SavedDashboardWidget[]) => {
      if (!ENABLE_DASHBOARD_WIDGETS || !userId) return;
      writeToStorage(userId, next);
      const payload: SavedDashboardWidgetPreference[] = next.map((w) => ({
        id: w.id,
        period: w.period,
      }));
      dispatch(
        setEmployeeDashboardWidgets({
          employeeId: userId,
          widgets: payload,
        })
      );
    },
    [dispatch, userId]
  );

  const addWidget = useCallback(
    (id: DashboardWidgetId) => {
      if (widgets.some((w) => w.id === id)) return false;
      const def = WIDGET_REGISTRY_MAP[id];
      const next: SavedDashboardWidget[] = [
        ...widgets,
        { id, period: def?.defaultPeriod },
      ];
      commitWidgets(next);
      return true;
    },
    [commitWidgets, widgets]
  );

  const removeWidget = useCallback(
    (id: DashboardWidgetId) => {
      const next = widgets.filter((w) => w.id !== id);
      commitWidgets(next);
    },
    [commitWidgets, widgets]
  );

  const moveWidget = useCallback(
    (id: DashboardWidgetId, direction: 'up' | 'down') => {
      const idx = widgets.findIndex((w) => w.id === id);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= widgets.length) return;
      const next = [...widgets];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      commitWidgets(next);
    },
    [commitWidgets, widgets]
  );

  const setWidgetPeriod = useCallback(
    (id: DashboardWidgetId, period: WidgetPeriod) => {
      const next = widgets.map((w) => (w.id === id ? { ...w, period } : w));
      commitWidgets(next);
    },
    [commitWidgets, widgets]
  );

  const restoreWidgets = useCallback(
    (snapshot: SavedDashboardWidget[]) => {
      commitWidgets(snapshot);
    },
    [commitWidgets]
  );

  return {
    widgets,
    addWidget,
    removeWidget,
    moveWidget,
    setWidgetPeriod,
    restoreWidgets,
  };
}
