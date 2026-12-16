'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Building2,
  Briefcase,
  Kanban,
  CheckSquare,
  UserCog,
  BarChart3,
  Bell,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { ModuleKey } from '@/types/crm';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import {
  setMobileSidebarOpen,
  toggleSidebarCollapsed,
} from '@/store/slices/uiSlice';

interface NavItem {
  label: string;
  href: string;
  module: ModuleKey;
  icon: React.ElementType;
}

interface NavGroup {
  id: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    items: [
      {
        label: 'Dashboard',
        href: '/dashboard',
        module: 'Dashboard',
        icon: LayoutDashboard,
      },
    ],
  },
  {
    id: 'sales',
    items: [
      { label: 'Leads', href: '/leads', module: 'Leads', icon: Users },
      {
        label: 'Customers',
        href: '/customers',
        module: 'Customers',
        icon: Building2,
      },
      { label: 'Deals', href: '/deals', module: 'Deals', icon: Briefcase },
      {
        label: 'Pipelines',
        href: '/pipelines',
        module: 'Pipelines',
        icon: Kanban,
      },
    ],
  },
  {
    id: 'operations',
    items: [
      {
        label: 'Tasks & Follow-ups',
        href: '/tasks',
        module: 'Tasks',
        icon: CheckSquare,
      },
      {
        label: 'Employees',
        href: '/employees',
        module: 'Employees',
        icon: UserCog,
      },
      {
        label: 'Reports & Analysis',
        href: '/reports',
        module: 'Reports',
        icon: BarChart3,
      },
    ],
  },
  {
    id: 'system',
    items: [
      {
        label: 'Notifications',
        href: '/notifications',
        module: 'Notifications',
        icon: Bell,
      },
      {
        label: 'Settings',
        href: '/settings',
        module: 'Settings',
        icon: Settings,
      },
    ],
  },
];

interface TooltipState {
  label: string;
  top: number;
}

export function Sidebar() {
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);
  const collapsed = useAppSelector((s) => s.ui.sidebarCollapsed);
  const mobileOpen = useAppSelector((s) => s.ui.mobileSidebarOpen);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) =>
      hasAction(permissions, item.module, 'View')
    ),
  })).filter((group) => group.items.length > 0);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        dispatch(setMobileSidebarOpen(false));
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, dispatch]);

  const showTooltip = (
    label: string,
    target: HTMLElement,
    isMobile: boolean
  ) => {
    if (!collapsed || isMobile) return;
    const rect = target.getBoundingClientRect();
    setTooltip({ label, top: rect.top + rect.height / 2 });
  };

  const hideTooltip = () => setTooltip(null);

  const renderNavContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col bg-[var(--surface)] text-[var(--text-secondary)]">
      {/* Brand Header */}
      <div
        className={`flex h-14 shrink-0 items-center border-b border-[var(--border)] ${
          collapsed && !isMobile
            ? 'justify-center px-2'
            : 'justify-between px-3.5'
        }`}
      >
        {(!collapsed || isMobile) && (
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent)] text-xs font-semibold text-[var(--accent-foreground)]">
              {workspace.companyName.charAt(0)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold leading-tight text-[var(--text-primary)]">
                {workspace.companyName}
              </p>
              <p className="truncate text-[11px] leading-tight text-[var(--text-muted)]">
                /{workspace.slug}
              </p>
            </div>
          </div>
        )}

        {isMobile ? (
          <button
            type="button"
            onClick={() => dispatch(setMobileSidebarOpen(false))}
            aria-label="Close navigation"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              hideTooltip();
              dispatch(toggleSidebarCollapsed());
            }}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] md:inline-flex"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav
        aria-label="Main navigation"
        className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3.5"
      >
        {visibleGroups.map((group) => (
          <div key={group.id} className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href ||
                pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => {
                    if (isMobile) dispatch(setMobileSidebarOpen(false));
                  }}
                  onMouseEnter={(e) =>
                    showTooltip(item.label, e.currentTarget, isMobile)
                  }
                  onMouseLeave={hideTooltip}
                  onFocus={(e) =>
                    showTooltip(item.label, e.currentTarget, isMobile)
                  }
                  onBlur={hideTooltip}
                  aria-label={collapsed && !isMobile ? item.label : undefined}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 text-[13px] transition-colors duration-[var(--duration-fast)] ${
                    isMobile ? 'min-h-[44px] py-2.5' : 'h-9'
                  } ${collapsed && !isMobile ? 'justify-center px-0' : ''} ${
                    isActive
                      ? 'bg-[var(--accent-tint)] font-semibold text-[var(--accent-text)]'
                      : 'font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive
                        ? 'text-[var(--accent-text)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  />
                  {(!collapsed || isMobile) && (
                    <span className="truncate">{item.label}</span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden h-screen shrink-0 border-r border-[var(--border)] bg-[var(--surface)] transition-[width] duration-200 ease-[var(--ease-out)] md:block ${
          collapsed ? 'w-[64px]' : 'w-[232px]'
        }`}
      >
        {renderNavContent(false)}
      </aside>

      {/* Collapsed icon tooltip */}
      {collapsed && tooltip && (
        <div
          role="tooltip"
          style={{ top: tooltip.top }}
          className="pointer-events-none fixed left-[72px] z-50 hidden -translate-y-1/2 whitespace-nowrap rounded-[var(--radius-sm)] bg-[var(--text-primary)] px-2.5 py-1 text-xs font-medium text-[var(--surface)] shadow-[var(--shadow-popover)] md:block"
        >
          {tooltip.label}
        </div>
      )}

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            aria-hidden="true"
            className="fixed inset-0 bg-[var(--backdrop)] transition-opacity duration-200"
            onClick={() => dispatch(setMobileSidebarOpen(false))}
          />
          <aside
            aria-label="Mobile navigation"
            className="relative z-10 h-full w-[264px] max-w-[85vw] border-r border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-drawer)]"
          >
            {renderNavContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
