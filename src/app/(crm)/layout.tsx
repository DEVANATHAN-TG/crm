'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Sidebar } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { CommandPalette, ToastProvider } from '@/components/ui';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { authApi, hydrateAuthSession } from '@/lib/api/auth';
import { registerUnauthorizedHandler } from '@/lib/api/client';
import { performLogout } from '@/lib/auth/logout';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { logout } from '@/store/slices/authSlice';
import { clearPermissions } from '@/store/slices/permissionSlice';
import { clearWorkspace } from '@/store/slices/workspaceSlice';
import { clearEmployees } from '@/store/slices/employeeSlice';

function PageTransitionWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div
      key={pathname}
      style={{ animation: 'crm-page-fade 150ms var(--ease-out)' }}
    >
      <style>{`@keyframes crm-page-fade { from { opacity: 0; } to { opacity: 1; } }`}</style>
      {children}
    </div>
  );
}

function ShellSkeleton() {
  return (
    <div className="flex h-screen overflow-hidden bg-[var(--bg)]">
      <aside className="hidden h-screen w-[232px] shrink-0 border-r border-[var(--border)] bg-[var(--surface)] p-4 md:block">
        <div className="h-7 w-32 animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-subtle)]" />
        <div className="mt-6 space-y-2.5">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div
              key={idx}
              className="h-8 w-full animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-subtle)]"
            />
          ))}
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-6">
          <div className="h-8 w-64 animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-subtle)]" />
          <div className="h-8 w-36 animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-subtle)]" />
        </header>
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="h-8 w-48 animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-subtle)]" />
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-28 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]"
              />
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}

export default function CrmShellLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [isHydrating, setIsHydrating] = useState(!isAuthenticated);

  useEffect(() => {
    return registerUnauthorizedHandler((reason) => {
      void performLogout({
        dispatch,
        skipLogoutApi: true,
        redirectTo: `/login?reason=${reason}`,
      });
    });
  }, [dispatch]);

  useEffect(() => {
    const controller = new AbortController();

    async function hydrate() {
      try {
        const session = await authApi.me(controller.signal);
        if (controller.signal.aborted) return;
        hydrateAuthSession(dispatch, session);
      } catch {
        if (controller.signal.aborted) return;
        dispatch(logout());
        dispatch(clearPermissions());
        dispatch(clearWorkspace());
        dispatch(clearEmployees());
        router.replace('/login?reason=session_revoked');
      } finally {
        if (!controller.signal.aborted) {
          setIsHydrating(false);
        }
      }
    }

    if (!isAuthenticated) {
      void hydrate();
    }

    return () => {
      controller.abort();
    };
  }, [dispatch, isAuthenticated, router]);

  if (isHydrating || !isAuthenticated) {
    return (
      <ToastProvider>
        <ShellSkeleton />
        {/* Keep children mounted during SSR/validation so Next.js 16 instant-navigation checks don't drop the route segment */}
        <div hidden aria-hidden="true">
          {children}
        </div>
      </ToastProvider>
    );
  }

  return (
    <ToastProvider>
      <div className="flex h-screen overflow-hidden bg-[var(--bg)]">
        <Suspense
          fallback={
            <aside className="hidden h-screen w-[232px] shrink-0 border-r border-[var(--border)] bg-[var(--surface)] md:block" />
          }
        >
          <Sidebar />
        </Suspense>
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <Suspense
            fallback={
              <header className="h-14 shrink-0 border-b border-[var(--border)] bg-[var(--surface)]" />
            }
          >
            <Header />
          </Suspense>
          <main className="flex-1 overflow-y-auto p-4 sm:p-6">
            <ErrorBoundary>
              <Suspense fallback={children}>
                <PageTransitionWrapper>{children}</PageTransitionWrapper>
              </Suspense>
            </ErrorBoundary>
          </main>
        </div>
      </div>
      <CommandPalette />
    </ToastProvider>
  );
}
