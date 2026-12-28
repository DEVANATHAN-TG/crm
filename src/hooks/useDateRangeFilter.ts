import { useCallback, useEffect, useReducer } from 'react';
import {
  getDateRangeValidationError,
  getWorkspaceDefaultDateRange,
} from '@/lib/dateRange';

export interface DateRangeFilterState {
  draftFrom: string;
  draftTo: string;
  appliedFrom: string;
  appliedTo: string;
  hasUserEdited: boolean;
  initialized: boolean;
  timeZone: string;
  defaultToWorkspaceRange: boolean;
}

export type DateRangeFilterAction =
  | { type: 'SET_FROM'; value: string }
  | { type: 'SET_TO'; value: string }
  | { type: 'APPLY' }
  | { type: 'RESET'; timeZone?: string; now?: Date }
  | { type: 'SYNC_TIMEZONE'; timeZone: string; now?: Date };

function getDefaults(
  timeZone: string,
  defaultToWorkspaceRange: boolean,
  now?: Date
): { dateFrom: string; dateTo: string } {
  if (!defaultToWorkspaceRange) {
    return { dateFrom: '', dateTo: '' };
  }
  return getWorkspaceDefaultDateRange(timeZone, now);
}

export function createInitialDateRangeState(
  timeZone = 'UTC',
  defaultToWorkspaceRange = true,
  now?: Date
): DateRangeFilterState {
  const tz = timeZone || 'UTC';
  if (!now) {
    return {
      draftFrom: '',
      draftTo: '',
      appliedFrom: '',
      appliedTo: '',
      hasUserEdited: false,
      initialized: !defaultToWorkspaceRange,
      timeZone: tz,
      defaultToWorkspaceRange,
    };
  }
  const defaults = getDefaults(tz, defaultToWorkspaceRange, now);
  return {
    draftFrom: defaults.dateFrom,
    draftTo: defaults.dateTo,
    appliedFrom: defaults.dateFrom,
    appliedTo: defaults.dateTo,
    hasUserEdited: false,
    initialized: true,
    timeZone: tz,
    defaultToWorkspaceRange,
  };
}

export function dateRangeFilterReducer(
  state: DateRangeFilterState,
  action: DateRangeFilterAction
): DateRangeFilterState {
  switch (action.type) {
    case 'SET_FROM': {
      const nextFrom = action.value;
      const valid = !getDateRangeValidationError(nextFrom, state.draftTo);
      return {
        ...state,
        draftFrom: nextFrom,
        appliedFrom: valid ? nextFrom : state.appliedFrom,
        appliedTo: valid ? state.draftTo : state.appliedTo,
        hasUserEdited: true,
      };
    }
    case 'SET_TO': {
      const nextTo = action.value;
      const valid = !getDateRangeValidationError(state.draftFrom, nextTo);
      return {
        ...state,
        draftTo: nextTo,
        appliedFrom: valid ? state.draftFrom : state.appliedFrom,
        appliedTo: valid ? nextTo : state.appliedTo,
        hasUserEdited: true,
      };
    }
    case 'APPLY': {
      if (getDateRangeValidationError(state.draftFrom, state.draftTo)) {
        return state;
      }
      return {
        ...state,
        appliedFrom: state.draftFrom,
        appliedTo: state.draftTo,
      };
    }
    case 'RESET': {
      const tz = action.timeZone || state.timeZone;
      const defaults = getDefaults(
        tz,
        state.defaultToWorkspaceRange,
        action.now ?? new Date()
      );
      return {
        ...state,
        draftFrom: defaults.dateFrom,
        draftTo: defaults.dateTo,
        appliedFrom: defaults.dateFrom,
        appliedTo: defaults.dateTo,
        hasUserEdited: false,
        initialized: true,
        timeZone: tz,
      };
    }
    case 'SYNC_TIMEZONE': {
      const tz = action.timeZone || 'UTC';
      if (state.initialized && state.timeZone === tz) return state;
      if (state.hasUserEdited) {
        return { ...state, initialized: true, timeZone: tz };
      }
      const defaults = getDefaults(
        tz,
        state.defaultToWorkspaceRange,
        action.now ?? new Date()
      );
      return {
        ...state,
        draftFrom: defaults.dateFrom,
        draftTo: defaults.dateTo,
        appliedFrom: defaults.dateFrom,
        appliedTo: defaults.dateTo,
        initialized: true,
        timeZone: tz,
      };
    }
    default:
      return state;
  }
}

export function useDateRangeFilter(
  timeZone?: string | null,
  options?: { defaultToWorkspaceRange?: boolean }
) {
  const defaultToWorkspaceRange = options?.defaultToWorkspaceRange ?? true;
  const normalizedTz = timeZone || 'UTC';

  const [state, dispatch] = useReducer(
    dateRangeFilterReducer,
    undefined,
    () => createInitialDateRangeState(normalizedTz, defaultToWorkspaceRange)
  );

  useEffect(() => {
    dispatch({ type: 'SYNC_TIMEZONE', timeZone: normalizedTz, now: new Date() });
  }, [normalizedTz]);

  const setFrom = useCallback((value: string) => {
    dispatch({ type: 'SET_FROM', value });
  }, []);

  const setTo = useCallback((value: string) => {
    dispatch({ type: 'SET_TO', value });
  }, []);

  const apply = useCallback(() => {
    dispatch({ type: 'APPLY' });
  }, []);

  const reset = useCallback(() => {
    dispatch({ type: 'RESET', timeZone: normalizedTz, now: new Date() });
  }, [normalizedTz]);

  const validationError = getDateRangeValidationError(
    state.draftFrom,
    state.draftTo
  );

  return {
    draftFrom: state.draftFrom,
    draftTo: state.draftTo,
    appliedFrom: state.appliedFrom,
    appliedTo: state.appliedTo,
    validationError,
    setFrom,
    setTo,
    apply,
    reset,
  };
}
