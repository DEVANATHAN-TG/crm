'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Command } from 'cmdk';
import {
  Building2,
  CheckSquare,
  Contact2,
  GitBranch,
  Handshake,
  LayoutDashboard,
  Bell,
  Monitor,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  BarChart3,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import { useTheme } from '@/components/theme/ThemeProvider';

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
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, keywords: 'overview home kpi' },
  { label: 'Leads', href: '/leads', icon: UserPlus, keywords: 'enquiries prospects' },
  { label: 'Customers', href: '/customers', icon: Building2, keywords: 'companies contacts accounts' },
  { label: 'Deals', href: '/deals', icon: Handshake, keywords: 'opportunities revenue' },
  { label: 'Pipelines', href: '/pipelines', icon: GitBranch, keywords: 'stages kanban' },
  { label: 'Tasks', href: '/tasks', icon: CheckSquare, keywords: 'followups todos' },
  { label: 'Employees', href: '/employees', icon: Users, keywords: 'team staff directory' },
  { label: 'Reports', href: '/reports', icon: BarChart3, keywords: 'analytics metrics' },
  { label: 'Notifications', href: '/notifications', icon: Bell, keywords: 'alerts updates' },
  { label: 'Settings', href: '/settings', icon: Settings, keywords: 'workspace preferences' },
];

const QUICK_ACTIONS = [
  { label: 'New Lead', href: '/leads?new=1', keywords: 'create add lead enquiry' },
  { label: 'New Deal', href: '/deals?new=1', keywords: 'create add deal opportunity' },
  { label: 'New Task', href: '/tasks?new=1', keywords: 'create add task followup' },
];

export function CommandPalette({ open: controlledOpen, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();
  const { resolvedTheme, setMode } = useTheme();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [search, setSearch] = useState('');

  const isOpen = controlledOpen ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (!next) setSearch('');
    if (controlledOpen === undefined) {
      setUncontrolledOpen(next);
    }
    onOpenChange?.(next);
  };

  const leads = useAppSelector((s) => s.crm.leads);
  const companies = useAppSelector((s) => s.crm.companies);
  const contacts = useAppSelector((s) => s.crm.contacts);
  const deals = useAppSelector((s) => s.crm.deals);
  const tasks = useAppSelector((s) => s.crm.tasks);
  const employees = useAppSelector((s) => s.employees.employees);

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

  const navigate = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  if (!isOpen) return null;

  const activeLeads = leads.filter((l) => !l.isArchived).slice(0, 8);
  const activeCompanies = companies.filter((c) => !c.isArchived).slice(0, 6);
  const activeContacts = contacts.filter((c) => !c.isArchived).slice(0, 6);
  const activeDeals = deals.filter((d) => !d.isArchived).slice(0, 6);
  const activeTasks = tasks.filter((t) => !t.isArchived).slice(0, 6);
  const activeEmployees = employees.filter((e) => !e.isArchived).slice(0, 6);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-[var(--backdrop)] px-4 pt-[14vh]"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="w-full max-w-[540px] overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-popover)]"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Global command menu" className="flex flex-col">
          <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-3.5 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            <Command.Input
              autoFocus
              value={search}
              onValueChange={setSearch}
              placeholder="Search leads, deals, companies, pages, or actions..."
              className="w-full bg-transparent text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <kbd className="hidden sm:inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
              ESC
            </kbd>
          </div>

          <Command.List className="max-h-[360px] overflow-y-auto p-1.5">
            <Command.Empty className="py-8 text-center text-[13px] text-[var(--text-muted)]">
              No matching results found.
            </Command.Empty>

            <Command.Group
              heading="Quick Actions"
              className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-[var(--text-muted)]"
            >
              {QUICK_ACTIONS.map((action) => (
                <Command.Item
                  key={action.label}
                  value={`${action.label} ${action.keywords}`}
                  onSelect={() => navigate(action.href)}
                  className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-[13px] text-[var(--text-primary)] aria-selected:bg-[var(--accent-tint)]"
                >
                  <Plus className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                  <span className="font-medium">{action.label}</span>
                </Command.Item>
              ))}
              <Command.Item
                value="Toggle theme dark light appearance"
                onSelect={() => {
                  setMode(resolvedTheme === 'dark' ? 'light' : 'dark');
                  setOpen(false);
                }}
                className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-[13px] text-[var(--text-primary)] aria-selected:bg-[var(--accent-tint)]"
              >
                {resolvedTheme === 'dark' ? (
                  <Sun className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                ) : (
                  <Moon className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                )}
                <span className="font-medium">Toggle theme</span>
              </Command.Item>
              <Command.Item
                value="Theme: Light appearance"
                onSelect={() => {
                  setMode('light');
                  setOpen(false);
                }}
                className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-[13px] text-[var(--text-primary)] aria-selected:bg-[var(--accent-tint)]"
              >
                <Sun className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                <span>Theme: Light</span>
              </Command.Item>
              <Command.Item
                value="Theme: Dark appearance"
                onSelect={() => {
                  setMode('dark');
                  setOpen(false);
                }}
                className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-[13px] text-[var(--text-primary)] aria-selected:bg-[var(--accent-tint)]"
              >
                <Moon className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                <span>Theme: Dark</span>
              </Command.Item>
              <Command.Item
                value="Theme: System appearance os auto"
                onSelect={() => {
                  setMode('system');
                  setOpen(false);
                }}
                className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-[13px] text-[var(--text-primary)] aria-selected:bg-[var(--accent-tint)]"
              >
                <Monitor className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                <span>Theme: System</span>
              </Command.Item>
            </Command.Group>

            <Command.Group
              heading="Pages"
              className="mt-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-[var(--text-muted)]"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <Command.Item
                    key={item.href}
                    value={`${item.label} ${item.keywords}`}
                    onSelect={() => navigate(item.href)}
                    className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-[13px] text-[var(--text-primary)] aria-selected:bg-[var(--accent-tint)]"
                  >
                    <Icon className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    <span>{item.label}</span>
                  </Command.Item>
                );
              })}
            </Command.Group>

            {activeLeads.length > 0 && (
              <Command.Group
                heading="Leads"
                className="mt-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-[var(--text-muted)]"
              >
                {activeLeads.map((lead) => (
                  <Command.Item
                    key={lead.id}
                    value={`lead ${lead.fullName} ${lead.companyName ?? ''} ${lead.emailAddress}`}
                    onSelect={() => navigate(`/leads?lead=${lead.id}`)}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-[13px] text-[var(--text-primary)] aria-selected:bg-[var(--accent-tint)]"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <UserPlus className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      <span className="truncate font-medium">{lead.fullName}</span>
                      {lead.companyName && (
                        <span className="truncate text-xs text-[var(--text-muted)]">
                          {lead.companyName}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-xs text-[var(--text-secondary)]">
                      {lead.leadStatus}
                    </span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {activeDeals.length > 0 && (
              <Command.Group
                heading="Deals"
                className="mt-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-[var(--text-muted)]"
              >
                {activeDeals.map((deal) => (
                  <Command.Item
                    key={deal.id}
                    value={`deal ${deal.dealName} ${deal.serviceProduct}`}
                    onSelect={() => navigate(`/deals/${deal.id}`)}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-[13px] text-[var(--text-primary)] aria-selected:bg-[var(--accent-tint)]"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Handshake className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      <span className="truncate font-medium">{deal.dealName}</span>
                    </span>
                    <span className="shrink-0 text-xs text-[var(--text-secondary)] tabular-nums">
                      {deal.closureStatus}
                    </span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {activeCompanies.length > 0 && (
              <Command.Group
                heading="Companies"
                className="mt-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-[var(--text-muted)]"
              >
                {activeCompanies.map((company) => (
                  <Command.Item
                    key={company.id}
                    value={`company ${company.companyName} ${company.industry ?? ''}`}
                    onSelect={() => navigate(`/customers?company=${company.id}`)}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-[13px] text-[var(--text-primary)] aria-selected:bg-[var(--accent-tint)]"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      <span className="truncate font-medium">{company.companyName}</span>
                    </span>
                    {company.industry && (
                      <span className="shrink-0 text-xs text-[var(--text-muted)]">
                        {company.industry}
                      </span>
                    )}
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {activeContacts.length > 0 && (
              <Command.Group
                heading="Contacts"
                className="mt-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-[var(--text-muted)]"
              >
                {activeContacts.map((contact) => (
                  <Command.Item
                    key={contact.id}
                    value={`contact ${contact.fullName} ${contact.email}`}
                    onSelect={() => navigate(`/customers?contact=${contact.id}`)}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-[13px] text-[var(--text-primary)] aria-selected:bg-[var(--accent-tint)]"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Contact2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      <span className="truncate font-medium">{contact.fullName}</span>
                      <span className="truncate text-xs text-[var(--text-muted)]">
                        {contact.email}
                      </span>
                    </span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {activeTasks.length > 0 && (
              <Command.Group
                heading="Tasks"
                className="mt-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-[var(--text-muted)]"
              >
                {activeTasks.map((task) => (
                  <Command.Item
                    key={task.id}
                    value={`task ${task.taskTitle} ${task.status}`}
                    onSelect={() => navigate(`/tasks?task=${task.id}`)}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-[13px] text-[var(--text-primary)] aria-selected:bg-[var(--accent-tint)]"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <CheckSquare className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      <span className="truncate font-medium">{task.taskTitle}</span>
                    </span>
                    <span className="shrink-0 text-xs text-[var(--text-secondary)]">
                      {task.status}
                    </span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {activeEmployees.length > 0 && (
              <Command.Group
                heading="Team"
                className="mt-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-[var(--text-muted)]"
              >
                {activeEmployees.map((emp) => (
                  <Command.Item
                    key={emp.id}
                    value={`employee ${emp.fullName} ${emp.email} ${emp.designation ?? ''}`}
                    onSelect={() => navigate(`/employees?employee=${emp.id}`)}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-[13px] text-[var(--text-primary)] aria-selected:bg-[var(--accent-tint)]"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Users className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      <span className="truncate font-medium">{emp.fullName}</span>
                    </span>
                    {emp.designation && (
                      <span className="shrink-0 text-xs text-[var(--text-muted)]">
                        {emp.designation}
                      </span>
                    )}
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
