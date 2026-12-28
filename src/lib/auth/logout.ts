'use client';

import type { AppDispatch } from '@/store';
import { authApi } from '@/lib/api/auth';
import { beginLogout } from '@/lib/api/client';
import { clearEmployeeOptionsCache } from '@/hooks/useEmployeeOptions';
import { clearPipelinesCache } from '@/hooks/usePipelines';
import { logout } from '@/store/slices/authSlice';
import { clearEmployees } from '@/store/slices/employeeSlice';
import { clearPermissions } from '@/store/slices/permissionSlice';
import { clearWorkspace } from '@/store/slices/workspaceSlice';

const pollingStoppers = new Set<() => void>();

export function registerNotificationPollingStopper(fn: () => void): () => void {
  pollingStoppers.add(fn);
  return () => {
    pollingStoppers.delete(fn);
  };
}

export function stopNotificationPolling(): void {
  for (const stop of pollingStoppers) {
    try {
      stop();
    } catch {
      // ignore cleanup errors
    }
  }
}

export interface PerformLogoutOptions {
  dispatch: AppDispatch;
  skipLogoutApi?: boolean;
  redirectTo?: string;
}

export async function performLogout({
  dispatch,
  skipLogoutApi = false,
  redirectTo = '/login',
}: PerformLogoutOptions): Promise<void> {
  // 1. Mark logging out & abort all in-flight API requests
  beginLogout();

  // 2. Stop notification polling & focus listeners immediately
  stopNotificationPolling();

  // 3. Clear server session cookie if requested
  if (!skipLogoutApi) {
    try {
      await authApi.logout();
    } catch {
      // Proceed with local sign-out even if the network request fails
    }
  }

  // 4. Clear Redux state & hook caches
  dispatch(logout());
  dispatch(clearPermissions());
  dispatch(clearWorkspace());
  dispatch(clearEmployees());
  clearEmployeeOptionsCache();
  clearPipelinesCache();

  // 5. Hard navigation clears Next.js router cache & client state
  if (typeof window !== 'undefined') {
    window.location.replace(redirectTo);
  }
}
