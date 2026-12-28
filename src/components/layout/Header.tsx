'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Briefcase,
  Building2,
  ChevronDown,
  LogOut,
  Menu,
  Search,
  Shield,
  ShieldAlert,
  Target,
  Wrench,
  X,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setMobileSidebarOpen } from '@/store/slices/uiSlice';
import {
  VISIBILITY_SCOPE_LABELS,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import { ThemeSwitch } from '@/components/theme/ThemeSwitch';
import { performLogout } from '@/lib/auth/logout';
import { dashboardApi, GlobalSearchResponse } from '@/lib/api/dashboard';
import { NotificationBell } from './NotificationBell';

export function Header() {
  const router = useRouter();
  const dispatch = useAppDispatch();

  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);

  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Global debounced search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResults, setSearchResults] =
    useState<GlobalSearchResponse | null>(null);
  const searchRef = useRef<HTMLDivElement>(null);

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
      if (event.key === 'Escape') setUserMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [userMenuOpen]);

  // Close search dropdown on outside click or Escape
  useEffect(() => {
    if (!searchOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchRef.current &&
        !searchRef.current.contains(event.target as Node)
      ) {
        setSearchOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSearchOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [searchOpen]);

  // Debounced (300ms) API search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;

    let active = true;
    const timer = window.setTimeout(() => {
      setSearchLoading(true);
      dashboardApi
        .globalSearch(trimmed)
        .then((res) => {
          if (active) setSearchResults(res);
        })
        .catch(() => {
          if (active) setSearchResults({ leads: [], companies: [], deals: [] });
        })
        .finally(() => {
          if (active) setSearchLoading(false);
        });
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  const handleSearchSelect = (href: string) => {
    setSearchOpen(false);
    setSearchQuery('');
    setSearchResults(null);
    router.push(href);
  };

  const handleLogout = async () => {
    setUserMenuOpen(false);
    await performLogout({ dispatch });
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

  const hasResults =
    searchResults &&
    (searchResults.leads.length > 0 ||
      searchResults.companies.length > 0 ||
      searchResults.deals.length > 0 ||
      (searchResults.issues?.length ?? 0) > 0 ||
      (searchResults.capas?.length ?? 0) > 0);

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6">
      {/* Left: Mobile Menu (< 768px) + Global Search */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={() => dispatch(setMobileSidebarOpen(true))}
          aria-label="Open navigation"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] md:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="relative w-52 sm:w-72" ref={searchRef}>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            id="global-search"
            name="global-search"
            type="text"
            value={searchQuery}
            onFocus={() => {
              if (searchQuery.trim().length >= 2) setSearchOpen(true);
            }}
            onChange={(e) => {
              const val = e.target.value;
              setSearchQuery(val);
              if (val.trim().length >= 2) {
                setSearchOpen(true);
              } else {
                setSearchOpen(false);
                setSearchResults(null);
              }
            }}
            placeholder="Search leads, companies, deals..."
            aria-label="Global CRM search"
            className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] pl-8 pr-7 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--accent)] focus:bg-[var(--surface)] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchResults(null);
                setSearchOpen(false);
              }}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {searchOpen && (
            <div
              role="listbox"
              aria-label="Search results"
              className="absolute left-0 right-0 z-50 mt-1.5 max-h-80 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-popover)]"
            >
              {searchLoading ? (
                <div className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                  Searching...
                </div>
              ) : !hasResults ? (
                <div className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                  No matching records found.
                </div>
              ) : (
                <div className="divide-y divide-[var(--border)] py-1">
                  {searchResults.leads.length > 0 && (
                    <div>
                      <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        Leads
                      </p>
                      {searchResults.leads.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            handleSearchSelect(`/leads/${item.id}`)
                          }
                          className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
                        >
                          <Target className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                              {item.label}
                            </p>
                            <p className="truncate text-[11px] text-[var(--text-muted)]">
                              {item.subLabel}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.companies.length > 0 && (
                    <div>
                      <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        Companies
                      </p>
                      {searchResults.companies.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            handleSearchSelect(`/customers/${item.id}`)
                          }
                          className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
                        >
                          <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                              {item.label}
                            </p>
                            <p className="truncate text-[11px] text-[var(--text-muted)]">
                              {item.subLabel}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.deals.length > 0 && (
                    <div>
                      <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        Deals
                      </p>
                      {searchResults.deals.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            handleSearchSelect(`/deals/${item.id}`)
                          }
                          className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
                        >
                          <Briefcase className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                              {item.label}
                            </p>
                            <p className="truncate text-[11px] text-[var(--text-muted)]">
                              {item.subLabel}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {(searchResults.issues?.length ?? 0) > 0 && (
                    <div>
                      <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        Support Issues
                      </p>
                      {searchResults.issues!.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            handleSearchSelect(`/capa/issues/${item.id}`)
                          }
                          className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
                        >
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                              {item.label}
                            </p>
                            <p className="truncate text-[11px] text-[var(--text-muted)]">
                              {item.subLabel}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {(searchResults.capas?.length ?? 0) > 0 && (
                    <div>
                      <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        CAPAs
                      </p>
                      {searchResults.capas!.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            handleSearchSelect(`/capa/capas/${item.id}`)
                          }
                          className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
                        >
                          <Wrench className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                              {item.label}
                            </p>
                            <p className="truncate text-[11px] text-[var(--text-muted)]">
                              {item.subLabel}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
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
            className="flex h-9 items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 transition-colors hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent-subtle)] text-[10px] font-semibold text-[var(--accent)]">
              {initials}
            </span>
            <span className="hidden max-w-[120px] truncate text-[12px] font-medium text-[var(--text-primary)] sm:inline">
              {currentUser.fullName}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </button>

          {userMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 z-50 mt-2 w-64 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-2 shadow-[var(--shadow-popover)]"
            >
              <div className="border-b border-[var(--border)] px-2.5 pb-2.5 pt-1">
                <p className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                  {currentUser.fullName}
                </p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">
                  {currentUser.email}
                </p>
                <div className="mt-1.5 inline-flex items-center gap-1 rounded bg-[var(--accent-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                  <Shield className="h-3 w-3" />
                  {scopeLabel}
                </div>
              </div>

              <button
                type="button"
                role="menuitem"
                onClick={() => void handleLogout()}
                className="mt-1 flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-[12px] font-medium text-[var(--status-lost)] transition-colors hover:bg-[var(--status-lost)]/10 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
