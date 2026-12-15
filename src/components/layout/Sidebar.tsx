'use client';

import React from 'react';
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
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Overview',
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
    title: 'Sales & Pipeline',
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
    title: 'Operations',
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
    title: 'System',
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

export function Sidebar() {
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);
  const collapsed = useAppSelector((s) => s.ui.sidebarCollapsed);
  const mobileOpen = useAppSelector((s) => s.ui.mobileSidebarOpen);

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) =>
      hasAction(permissions, item.module, 'View')
    ),
  })).filter((group) => group.items.length > 0);

  const renderNavContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col bg-white text-slate-700">
      {/* Brand Header */}
      <div
        className={`flex h-16 shrink-0 items-center border-b border-slate-200 ${
          collapsed && !isMobile
            ? 'justify-center px-2'
            : 'justify-between px-4'
        }`}
      >
        {(!collapsed || isMobile) && (
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
              {workspace.companyName.charAt(0)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">
                {workspace.companyName}
              </p>
              <p className="truncate text-[11px] text-slate-400">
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
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => dispatch(toggleSidebarCollapsed())}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 lg:inline-flex"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {visibleGroups.map((group) => (
          <div key={group.title}>
            {(!collapsed || isMobile) && (
              <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {group.title}
              </p>
            )}
            <div className="space-y-0.5">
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
                    title={collapsed && !isMobile ? item.label : undefined}
                    className={`flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                      collapsed && !isMobile ? 'justify-center' : ''
                    } ${
                      isActive
                        ? 'bg-indigo-50 font-semibold text-indigo-700'
                        : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-indigo-600' : 'text-slate-400'
                      }`}
                    />
                    {(!collapsed || isMobile) && (
                      <span className="truncate">{item.label}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden h-screen shrink-0 border-r border-slate-200 bg-white transition-all duration-200 lg:block ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => dispatch(setMobileSidebarOpen(false))}
          />
          <aside className="relative z-10 h-full w-64 border-r border-slate-200 bg-white shadow-xl">
            {renderNavContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
