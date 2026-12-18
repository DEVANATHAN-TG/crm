'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, LogOut, Menu, Search, Shield } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { logout, switchEmployee } from '@/store/slices/authSlice';
import { setMobileSidebarOpen } from '@/store/slices/uiSlice';
import {
  VISIBILITY_SCOPE_LABELS,
  selectAvailableEmployees,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import { Select, openCommandPalette } from '@/components/ui';
import { ThemeSwitch } from '@/components/theme/ThemeSwitch';
import { authApi } from '@/lib/api/auth';
import { NotificationBell } from './NotificationBell';

export function Header() {
  const router = useRouter();
  const dispatch = useAppDispatch();

  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const availableEmployees = useAppSelector(selectAvailableEmployees);

  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const isDev =
    process.env.NODE_ENV === 'development' &&
    process.env.NEXT_PUBLIC_USE_MOCK === 'true';

  useEffect(() => {
    if (!userMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(event.target as Node)
      ) {
        setUserMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [userMenuOpen]);

  const handleLogout = async () => {
    setUserMenuOpen(false);
    try {
      await authApi.logout();
    } catch {
      // Proceed with local sign-out even if the network request fails
    }
    dispatch(logout());
    router.push('/login');
  };

  const initials = currentUser.fullName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const scopeLabel = permissions.isWorkspaceOwner
    ? 'Workspace Owner'
    : VISIBILITY_SCOPE_LABELS[permissions.modulePermissions.Leads.scope];

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6">
      {/* Left: Mobile Menu (< 768px) + Command Palette Trigger */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={() => dispatch(setMobileSidebarOpen(true))}
          aria-label="Open navigation"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] md:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => openCommandPalette()}
          aria-label="Open command palette (Ctrl+K or Cmd+K)"
          className="inline-flex h-9 items-center gap-2.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 text-[13px] text-[var(--text-muted)] transition-colors duration-[var(--duration-fast)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:w-64 sm:justify-between"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Search or jump to...</span>
            <span className="sm:hidden">Search</span>
          </span>
          <kbd className="hidden rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--text-muted)] sm:inline-block">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Right: Theme Switch + Notification Bell + User Menu / Scope */}
      <div className="flex items-center gap-2.5">
        <ThemeSwitch />
        <NotificationBell />

        <div className="relative" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => setUserMenuOpen((prev) => !prev)}
            aria-expanded={userMenuOpen}
            aria-haspopup="menu"
            aria-label="User menu"
            className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-transparent px-1.5 py-1 text-left transition-colors duration-[var(--duration-fast)] hover:border-[var(--border)] hover:bg-[var(--surface-subtle)]"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-tint)] text-xs font-semibold text-[var(--accent-text)]">
              {initials}
            </div>
            <div className="hidden sm:block">
              <p className="text-xs font-semibold leading-tight text-[var(--text-primary)]">
                {currentUser.fullName}
              </p>
              <p className="text-[11px] leading-tight text-[var(--text-muted)]">
                {currentUser.designation}
              </p>
            </div>
            <ChevronDown className="hidden h-3.5 w-3.5 text-[var(--text-muted)] sm:block" />
          </button>

          {userMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-popover)]"
            >
              <div className="border-b border-[var(--border)] px-3.5 py-3">
                <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  {currentUser.fullName}
                </p>
                <p className="truncate text-[11px] text-[var(--text-secondary)]">
                  {currentUser.designation}
                </p>
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  <Shield className="h-3 w-3 text-[var(--accent-text)]" />
                  <span>{scopeLabel}</span>
                </div>
              </div>

              {isDev && (
                <div className="border-b border-[var(--border)] px-3.5 py-2.5">
                  <Select
                    label="Switch account"
                    aria-label="Switch active employee"
                    value={currentUser.id}
                    onChange={(e) => {
                      dispatch(switchEmployee(e.target.value));
                      setUserMenuOpen(false);
                    }}
                    options={availableEmployees.map((emp) => ({
                      value: emp.id,
                      label: `${emp.fullName} (${emp.designation})`,
                    }))}
                  />
                </div>
              )}

              <div className="p-1.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-xs font-medium text-[var(--status-lost)] transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-subtle)]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
