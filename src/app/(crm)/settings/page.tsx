'use client';

import React, { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Building2,
  ScrollText,
  ShieldAlert,
  UserCog,
} from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import { PageHeader } from '@/components/layout/PageHeader';
import { Select } from '@/components/ui';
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
  { key: 'audit-logs', label: 'Security Audit & Activity', icon: ScrollText },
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
        <div className="rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--surface)] p-8 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--status-lost)]/10 text-[var(--status-lost)]">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-lg font-semibold text-[var(--text-primary)]">
            Access Restricted
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            You do not have{' '}
            <span className="font-medium text-[var(--text-primary)]">
              Settings: View
            </span>{' '}
            permission in{' '}
            <span className="font-medium text-[var(--text-primary)]">
              {workspace.companyName}
            </span>
            . Contact your Workspace Owner to request access.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Settings"
        subtitle={`Manage ${workspace.companyName} configuration, personal profile, and audit logs.`}
      />

      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        {/* Mobile Section Switcher (< 768px) */}
        <div className="md:hidden">
          <Select
            aria-label="Settings section"
            value={activeTab}
            onChange={(e) =>
              handleSelectTab(resolveSettingsTab(e.target.value))
            }
            options={SETTINGS_TABS.map((t) => ({
              value: t.key,
              label: t.label,
            }))}
          />
        </div>

        {/* Desktop Left Sub-Navigation (>= 768px) */}
        <nav
          aria-label="Settings sections"
          className="hidden w-56 shrink-0 flex-col gap-1 md:flex"
        >
          {SETTINGS_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSelectTab(tab.key)}
                className={`flex items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-left text-[13px] font-medium transition-colors duration-[var(--duration-fast)] cursor-pointer ${
                  isActive
                    ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Active Section Content */}
        <div className="min-w-0 flex-1">
          {activeTab === 'workspace' && <WorkspaceConfigTab />}
          {activeTab === 'profile' && <ProfilePreferencesTab />}
          {activeTab === 'audit-logs' && <SecurityAuditLogsTab />}
        </div>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-[var(--text-muted)]">Loading...</div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
