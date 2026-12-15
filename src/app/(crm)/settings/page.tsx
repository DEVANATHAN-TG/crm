'use client';

import React, { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Building2,
  ScrollText,
  Settings,
  ShieldAlert,
  UserCog,
} from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import { WorkspaceConfigTab } from '@/components/settings/WorkspaceConfigTab';
import { ProfilePreferencesTab } from '@/components/settings/ProfilePreferencesTab';
import { SecurityAuditLogsTab } from '@/components/settings/SecurityAuditLogsTab';

type SettingsTabKey = 'workspace' | 'profile' | 'audit-logs';

const SETTINGS_TABS: {
  key: SettingsTabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'workspace', label: 'Workspace Config', icon: Building2 },
  { key: 'profile', label: 'Profile & Preferences', icon: UserCog },
  { key: 'audit-logs', label: 'Security Audit & Activity Explorer', icon: ScrollText },
];

function resolveSettingsTab(rawTab: string | null): SettingsTabKey {
  if (
    rawTab === 'profile' ||
    rawTab === 'audit-logs' ||
    rawTab === 'workspace'
  ) {
    return rawTab;
  }
  return 'workspace';
}

function SettingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);

  const canViewSettings = hasAction(permissions, 'Settings', 'View');
  const activeTab = resolveSettingsTab(searchParams.get('tab'));

  const handleSelectTab = (tab: SettingsTabKey) => {
    router.replace(`/settings?tab=${tab}`, { scroll: false });
  };

  if (!canViewSettings) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <div className="rounded-xl border border-rose-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-semibold text-slate-900">
            Access Restricted
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            You do not have <span className="font-medium">Settings: View</span>{' '}
            permission in{' '}
            <span className="font-medium">{workspace.companyName}</span>.
            Contact your Workspace Owner to request access.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Settings className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Workspace Settings &amp; Governance
            </h1>
            <p className="text-sm text-slate-500">
              Manage {workspace.companyName} configuration, personal profile,
              notification preferences, and the Centralized Audit Explorer.
            </p>
          </div>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="border-b border-slate-200">
        <nav
          aria-label="Settings tabs"
          className="-mb-px flex flex-wrap gap-2 sm:gap-6"
        >
          {SETTINGS_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSelectTab(tab.key)}
                className={`inline-flex items-center gap-2 border-b-2 px-1 py-3 text-sm font-medium transition-colors ${
                  isActive
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Active Tab Content */}
      <div>
        {activeTab === 'workspace' && <WorkspaceConfigTab />}
        {activeTab === 'profile' && <ProfilePreferencesTab />}
        {activeTab === 'audit-logs' && <SecurityAuditLogsTab />}
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}
    >
      <SettingsContent />
    </Suspense>
  );
}
