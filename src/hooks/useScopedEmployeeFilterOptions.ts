'use client';

import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api/client';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import { ModuleKey } from '@/types/crm';

export interface ScopedEmployeeFilterOption {
  id: string;
  fullName: string;
  isMe: boolean;
}

const cacheByModule = new Map<string, ScopedEmployeeFilterOption[]>();
const inFlightByModule = new Map<
  string,
  Promise<ScopedEmployeeFilterOption[]>
>();

export function clearScopedEmployeeFilterCache(): void {
  cacheByModule.clear();
  inFlightByModule.clear();
}

async function fetchScopedOptions(
  module: ModuleKey,
  signal?: AbortSignal
): Promise<ScopedEmployeeFilterOption[]> {
  const cached = cacheByModule.get(module);
  if (cached) return cached;

  const existing = inFlightByModule.get(module);
  if (existing) return existing;

  const promise = apiClient
    .get<ScopedEmployeeFilterOption[]>(
      `/api/employees/filter-options?module=${encodeURIComponent(module)}`,
      { signal }
    )
    .then((items) => {
      cacheByModule.set(module, items);
      return items;
    })
    .finally(() => {
      if (inFlightByModule.get(module) === promise) {
        inFlightByModule.delete(module);
      }
    });

  inFlightByModule.set(module, promise);
  return promise;
}

export function useScopedEmployeeFilterOptions(
  module: ModuleKey,
  enabled = true
) {
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const permissions = useAppSelector(selectCurrentPermissions);
  const canView =
    enabled && isAuthenticated && hasAction(permissions, module, 'View');

  const [options, setOptions] = useState<ScopedEmployeeFilterOption[]>(() =>
    canView ? cacheByModule.get(module) ?? [] : []
  );
  const [isLoading, setIsLoading] = useState(
    () => canView && !cacheByModule.has(module)
  );

  useEffect(() => {
    if (!canView) return;
    if (cacheByModule.has(module)) return;

    const controller = new AbortController();
    fetchScopedOptions(module, controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) {
          setOptions(items);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setOptions([]);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [canView, module]);

  const resolvedOptions = canView ? cacheByModule.get(module) ?? options : [];
  return {
    options: resolvedOptions,
    isLoading: canView && !cacheByModule.has(module) ? isLoading : false,
    /** Hide the Employee filter dropdown when the caller can only see themselves. */
    shouldShowFilter: resolvedOptions.length > 1,
  };
}
