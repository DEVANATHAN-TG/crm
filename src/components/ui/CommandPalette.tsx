'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Briefcase,
  Building2,
  CheckSquare,
  GitBranch,
  LayoutDashboard,
  PieChart,
  Search,
  Settings,
  Target,
  Users,
} from 'lucide-react';
import { Command } from 'cmdk';
import { dashboardApi, GlobalSearchResponse } from '@/lib/api/dashboard';

const OPEN_EVENT = 'crm:open-command-palette';

export function openCommandPalette() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_EVENT));
  }
}

export interface CommandPaletteProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const NAV_ITEMS = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Leads', href: '/leads', icon: Target },
  { label: 'Customers', href: '/customers', icon: Building2 },
  { label: 'Deals', href: '/deals', icon: Briefcase },
  { label: 'Pipelines', href: '/pipelines', icon: GitBranch },
  { label: 'Tasks & Follow-ups', href: '/tasks', icon: CheckSquare },
  { label: 'Employees', href: '/employees', icon: Users },
  { label: 'Reports', href: '/reports', icon: PieChart },
  { label: 'Settings', href: '/settings', icon: Settings },
];

export function CommandPalette({
  open: controlledOpen,
  onOpenChange,
}: CommandPaletteProps) {
  const router = useRouter();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<GlobalSearchResponse>({
    leads: [],
    companies: [],
    deals: [],
  });

  const isOpen = controlledOpen ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (!next) {
      setSearch('');
      setResults({ leads: [], companies: [], deals: [] });
    }
    if (controlledOpen === undefined) {
      setUncontrolledOpen(next);
    }
    onOpenChange?.(next);
  };

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!isOpen);
      } else if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        setOpen(false);
      }
    }

    function handleCustomOpen() {
      setOpen(true);
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener(OPEN_EVENT, handleCustomOpen);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener(OPEN_EVENT, handleCustomOpen);
    };
  });

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = search.trim();
    if (trimmed.length < 2) return;

    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      dashboardApi
        .globalSearch(trimmed)
        .then((res) => {
          if (active) setResults(res);
        })
        .catch(() => {
          if (active) setResults({ leads: [], companies: [], deals: [] });
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isOpen, search]);

  const navigate = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-[var(--backdrop)] px-4 pt-[14vh]"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-popover)]"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Command Menu" shouldFilter={search.trim().length < 2}>
          <div className="flex items-center gap-2 border-b border-[var(--border)] px-3.5">
            <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            <Command.Input
              autoFocus
              value={search}
              onValueChange={(val) => {
                setSearch(val);
                if (val.trim().length < 2) {
                  setResults({ leads: [], companies: [], deals: [] });
                }
              }}
              placeholder="Search leads, companies, deals, or jump to page..."
              className="h-11 w-full bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>

          <Command.List className="max-h-80 overflow-y-auto p-2">
            {loading && (
              <div className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                Searching...
              </div>
            )}

            <Command.Empty className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">
              No matches found.
            </Command.Empty>

            <Command.Group
              heading="Navigation"
              className="text-[11px] font-semibold text-[var(--text-muted)] [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <Command.Item
                    key={item.href}
                    value={item.label}
                    onSelect={() => navigate(item.href)}
                    className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-[13px] text-[var(--text-primary)] aria-selected:bg-[var(--accent-subtle)] aria-selected:text-[var(--accent)]"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    <span>{item.label}</span>
                  </Command.Item>
                );
              })}
            </Command.Group>

            {results.leads.length > 0 && (
              <Command.Group
                heading="Leads"
                className="mt-1 text-[11px] font-semibold text-[var(--text-muted)] [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5"
              >
                {results.leads.map((item) => (
                  <Command.Item
                    key={item.id}
                    value={`lead ${item.label} ${item.subLabel}`}
                    onSelect={() => navigate(`/leads/${item.id}`)}
                    className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-[13px] text-[var(--text-primary)] aria-selected:bg-[var(--accent-subtle)]"
                  >
                    <Target className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.label}</p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">
                        {item.subLabel}
                      </p>
                    </div>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {results.companies.length > 0 && (
              <Command.Group
                heading="Companies"
                className="mt-1 text-[11px] font-semibold text-[var(--text-muted)] [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5"
              >
                {results.companies.map((item) => (
                  <Command.Item
                    key={item.id}
                    value={`company ${item.label} ${item.subLabel}`}
                    onSelect={() => navigate(`/customers/${item.id}`)}
                    className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-[13px] text-[var(--text-primary)] aria-selected:bg-[var(--accent-subtle)]"
                  >
                    <Building2 className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.label}</p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">
                        {item.subLabel}
                      </p>
                    </div>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {results.deals.length > 0 && (
              <Command.Group
                heading="Deals"
                className="mt-1 text-[11px] font-semibold text-[var(--text-muted)] [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5"
              >
                {results.deals.map((item) => (
                  <Command.Item
                    key={item.id}
                    value={`deal ${item.label} ${item.subLabel}`}
                    onSelect={() => navigate(`/deals/${item.id}`)}
                    className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-[13px] text-[var(--text-primary)] aria-selected:bg-[var(--accent-subtle)]"
                  >
                    <Briefcase className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.label}</p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">
                        {item.subLabel}
                      </p>
                    </div>
                  </Command.Item>
                ))}
              </Command.Group>
            )}
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
