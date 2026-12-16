'use client';

import React, { Suspense, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Sidebar } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { CommandPalette, ToastProvider } from '@/components/ui';
import { useAppSelector } from '@/store/hooks';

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

export default function CrmShellLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace('/login');
    }
  }, [isAuthenticated, router]);

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-sm text-[var(--text-secondary)]">
        Redirecting to sign in...
      </div>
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
            <Suspense fallback={children}>
              <PageTransitionWrapper>{children}</PageTransitionWrapper>
            </Suspense>
          </main>
        </div>
      </div>
      <CommandPalette />
    </ToastProvider>
  );
}
