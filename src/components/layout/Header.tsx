'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  LogOut,
  Search,
  Building2,
  Users,
  Briefcase,
  Menu,
  Plus,
  UserCheck,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { logout, switchEmployee } from '@/store/slices/authSlice';
import {
  DEFAULT_DASHBOARD_CONFIG,
  setEmployeeDashboardConfig,
  setMobileSidebarOpen,
} from '@/store/slices/uiSlice';
import { DashboardConfigMenu } from '@/components/dashboard/DashboardConfigMenu';
import {
  canAccessRecord,
  selectAvailableEmployees,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import { NotificationBell } from './NotificationBell';

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/leads': 'Leads',
  '/customers': 'Customers',
  '/deals': 'Deals',
  '/pipelines': 'Pipelines',
  '/tasks': 'Tasks & Follow-ups',
  '/employees': 'Employees',
  '/reports': 'Reports & Analysis',
  '/notifications': 'Notifications',
  '/settings': 'Settings',
};

function resolvePageTitle(pathname: string): string {
  const exact = ROUTE_TITLES[pathname];
  if (exact) return exact;
  const matchedPrefix = Object.keys(ROUTE_TITLES).find((prefix) =>
    pathname.startsWith(`${prefix}/`)
  );
  return matchedPrefix ? `${ROUTE_TITLES[matchedPrefix]} · Details` : 'CRM';
}

export function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const dispatch = useAppDispatch();

  const currentUser = useAppSelector(selectCurrentUser);
  const activeDashboardConfig = useAppSelector(
    (s) => s.ui.dashboardConfigs[currentUser.id] ?? DEFAULT_DASHBOARD_CONFIG
  );
  const [configMenuOpen, setConfigMenuOpen] = useState(false);
  const configMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!configMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        configMenuRef.current &&
        !configMenuRef.current.contains(event.target as Node)
      ) {
        setConfigMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [configMenuOpen]);
  const permissions = useAppSelector(selectCurrentPermissions);
  const availableEmployees = useAppSelector(selectAvailableEmployees);
  const employees = useAppSelector((s) => s.employees.employees);
  const reportingHierarchy = useAppSelector(
    (s) => s.employees.reportingHierarchy
  );
  const leads = useAppSelector((s) => s.crm.leads);
  const companies = useAppSelector((s) => s.crm.companies);
  const deals = useAppSelector((s) => s.crm.deals);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [devMenuOpen, setDevMenuOpen] = useState(false);

  const pageTitle = resolvePageTitle(pathname);
  const isDev = process.env.NODE_ENV === 'development';

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const checkAccess = (
      mod: 'Leads' | 'Customers' | 'Deals',
      ownerId?: string,
      assignedToId?: string
    ) =>
      canAccessRecord({
        permissions,
        currentUserId: currentUser.id,
        module: mod,
        ownerId,
        assignedToId,
        reportingHierarchy,
        employees,
      });

    const leadHits = leads
      .filter(
        (l) =>
          !l.isArchived &&
          checkAccess('Leads', l.createdBy, l.assignedEmployeeId) &&
          (l.fullName.toLowerCase().includes(q) ||
            (l.companyName ?? '').toLowerCase().includes(q))
      )
      .slice(0, 3)
      .map((l) => ({
        id: l.id,
        label: l.fullName,
        sub: l.companyName ?? l.serviceInterested,
        type: 'Lead' as const,
        href: `/leads/${l.id}`,
      }));

    const companyHits = companies
      .filter(
        (c) =>
          !c.isArchived &&
          checkAccess('Customers', c.createdBy, c.assignedEmployeeId) &&
          c.companyName.toLowerCase().includes(q)
      )
      .slice(0, 3)
      .map((c) => ({
        id: c.id,
        label: c.companyName,
        sub: c.industry ?? 'Company',
        type: 'Company' as const,
        href: `/customers/${c.id}`,
      }));

    const dealHits = deals
      .filter(
        (d) =>
          !d.isArchived &&
          checkAccess('Deals', d.assignedEmployeeId, d.assignedEmployeeId) &&
          d.dealName.toLowerCase().includes(q)
      )
      .slice(0, 3)
      .map((d) => ({
        id: d.id,
        label: d.dealName,
        sub: d.serviceProduct,
        type: 'Deal' as const,
        href: `/deals/${d.id}`,
      }));

    return [...leadHits, ...companyHits, ...dealHits];
  }, [
    searchQuery,
    leads,
    companies,
    deals,
    permissions,
    currentUser.id,
    reportingHierarchy,
    employees,
  ]);

  const handleLogout = () => {
    dispatch(logout());
    router.push('/login');
  };

  const initials = currentUser.fullName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
      {/* Left: Mobile Menu + Page Title */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={() => dispatch(setMobileSidebarOpen(true))}
          aria-label="Open navigation"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="truncate text-sm font-semibold text-slate-900 sm:text-base">
          {pageTitle}
        </h1>
      </div>

      {/* Center: Global Scoped Search */}
      <div className="relative hidden max-w-md flex-1 md:block">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search leads, companies, deals..."
          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-800 outline-none transition-colors focus:border-indigo-500 focus:bg-white focus:ring-1 focus:ring-indigo-500"
        />

        {searchFocused && searchQuery.trim().length > 0 && (
          <div className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            {searchResults.length === 0 ? (
              <p className="px-4 py-3 text-xs text-slate-500">
                No accessible records match &ldquo;{searchQuery}&rdquo;.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {searchResults.map((item) => (
                  <button
                    key={`${item.type}-${item.id}`}
                    type="button"
                    onMouseDown={() => {
                      setSearchQuery('');
                      router.push(item.href);
                    }}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50"
                  >
                    {item.type === 'Lead' && (
                      <Users className="h-4 w-4 shrink-0 text-sky-600" />
                    )}
                    {item.type === 'Company' && (
                      <Building2 className="h-4 w-4 shrink-0 text-indigo-600" />
                    )}
                    {item.type === 'Deal' && (
                      <Briefcase className="h-4 w-4 shrink-0 text-emerald-600" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {item.label}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {item.type} · {item.sub}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: Configure Dashboard + Notification Bell + User Profile & Logout */}
      <div className="flex items-center gap-3">
        {pathname === '/dashboard' && (
          <div className="relative" ref={configMenuRef}>
            <button
              type="button"
              onClick={() => setConfigMenuOpen((prev) => !prev)}
              aria-label="Configure dashboard view"
              aria-expanded={configMenuOpen}
              title="Configure dashboard view"
              className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                configMenuOpen
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-600'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600'
              }`}
            >
              <Plus className="h-4 w-4" />
            </button>

            {configMenuOpen && (
              <DashboardConfigMenu
                currentConfig={activeDashboardConfig}
                onChange={(config) =>
                  dispatch(
                    setEmployeeDashboardConfig({
                      employeeId: currentUser.id,
                      config,
                    })
                  )
                }
              />
            )}
          </div>
        )}
        <NotificationBell />

        <div className="relative flex items-center gap-2.5 border-l border-slate-200 pl-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700">
            {initials}
          </div>
          <div className="hidden text-left sm:block">
            <p className="text-xs font-semibold leading-tight text-slate-900">
              {currentUser.fullName}
            </p>
            <p className="text-[11px] text-slate-500">
              {currentUser.designation}
            </p>
          </div>

          {isDev && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setDevMenuOpen((prev) => !prev)}
                title="Development User Switcher"
                aria-label="Development User Switcher"
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-indigo-600"
              >
                <UserCheck className="h-4 w-4" />
              </button>
              {devMenuOpen && (
                <div className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Dev Account Switcher
                  </p>
                  <select
                    aria-label="Switch active employee"
                    value={currentUser.id}
                    onChange={(e) => {
                      dispatch(switchEmployee(e.target.value));
                      setDevMenuOpen(false);
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500"
                  >
                    {availableEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.fullName} ({emp.designation})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleLogout}
            title="Sign Out"
            aria-label="Sign Out"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-rose-600"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
