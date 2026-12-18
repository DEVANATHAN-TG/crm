'use client';

import { useCallback, useEffect, useState } from 'react';
import { employeesApi, mapListItemToFrontend } from '@/lib/api/employees';
import { ApiError } from '@/lib/api/client';
import { Employee } from '@/types/crm';

export function useEmployeeOptions() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;

    employeesApi
      .listEmployees({ isArchived: false, limit: 100 })
      .then(({ items }) => {
        if (!active) return;
        setEmployees(items.map((dto) => mapListItemToFrontend(dto).employee));
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'Failed to load employees');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadTick]);

  return { employees, isLoading, error, reload };
}
