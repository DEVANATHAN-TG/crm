'use client';

import { useCallback, useEffect, useState } from 'react';
import { EmployeeOptionApiDto, employeesApi } from '@/lib/api/employees';
import { ApiError } from '@/lib/api/client';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import { Employee } from '@/types/crm';

let cachedEmployees: Employee[] | null = null;
let inFlightPromise: Promise<Employee[]> | null = null;

export function clearEmployeeOptionsCache(): void {
  cachedEmployees = null;
  inFlightPromise = null;
}

function mapOptionToEmployee(opt: EmployeeOptionApiDto): Employee {
  return {
    id: opt.id,
    workspaceId: '',
    fullName: opt.fullName,
    email: '',
    designation: opt.designation,
    accountStatus: 'Active',
    isArchived: false,
    notificationPreferences: {
      leadAlerts: true,
      taskReminders: true,
      dealUpdates: true,
      systemAnnouncements: true,
      capaAlerts: true,
    },
    createdAt: '',
  };
}

async function fetchEmployeeOptions(forceRefresh = false): Promise<Employee[]> {
  if (!forceRefresh && cachedEmployees) {
    return cachedEmployees;
  }
  if (!forceRefresh && inFlightPromise) {
    return inFlightPromise;
  }

  const promise = employeesApi
    .listOptions({ limit: 100 })
    .then((items) => {
      const mapped = items.map(mapOptionToEmployee);
      cachedEmployees = mapped;
      return mapped;
    })
    .finally(() => {
      if (inFlightPromise === promise) {
        inFlightPromise = null;
      }
    });

  inFlightPromise = promise;
  return promise;
}

export function useEmployeeOptions(enabled = true) {
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const permissions = useAppSelector(selectCurrentPermissions);

  const canFetchOptions =
    enabled &&
    isAuthenticated &&
    (hasAction(permissions, 'Employees', 'View') ||
      hasAction(permissions, 'Leads', 'Assign') ||
      hasAction(permissions, 'Customers', 'Assign') ||
      hasAction(permissions, 'Deals', 'Assign') ||
      hasAction(permissions, 'Tasks', 'Assign'));

  const [employees, setEmployees] = useState<Employee[]>(
    () => (canFetchOptions ? cachedEmployees ?? [] : [])
  );
  const [isLoading, setIsLoading] = useState(
    () => canFetchOptions && cachedEmployees === null
  );
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => {
    clearEmployeeOptionsCache();
    setIsLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!canFetchOptions) return;
    let active = true;

    fetchEmployeeOptions(reloadTick > 0)
      .then((mapped) => {
        if (!active) return;
        setEmployees(mapped);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof ApiError ? err.message : 'Failed to load employees');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [canFetchOptions, reloadTick]);

  return {
    employees: canFetchOptions ? employees : [],
    isLoading: canFetchOptions ? isLoading : false,
    error,
    reload,
  };
}
