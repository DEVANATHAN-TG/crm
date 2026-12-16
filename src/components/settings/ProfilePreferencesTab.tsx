'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit3,
  Lock,
  Mail,
  Monitor,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useTheme } from '@/components/theme/ThemeProvider';
import type { ThemeMode } from '@/components/theme/types';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  selectCurrentAuthAccount,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import {
  updateEmployeeProfile,
  updateNotificationPreferences,
} from '@/store/slices/employeeSlice';
import { appendAuditLog } from '@/store/slices/crmSlice';
import { Button, Input, StatusDot } from '@/components/ui';
import { formatDateTime } from '@/lib/formatters';
import { NotificationPreferences } from '@/types/crm';

interface PreferenceItem {
  key: keyof NotificationPreferences;
  label: string;
  description: string;
}

const PREFERENCE_ITEMS: PreferenceItem[] = [
  {
    key: 'leadAlerts',
    label: 'Lead Alerts',
    description:
      'Receive notifications when new leads are assigned to you or change status.',
  },
  {
    key: 'taskReminders',
    label: 'Task Reminders',
    description:
      'Get notified about upcoming task due dates and follow-up reminders.',
  },
  {
    key: 'dealUpdates',
    label: 'Deal Updates',
    description:
      'Track pipeline stage progressions, approvals, and Won/Lost deal outcomes.',
  },
  {
    key: 'systemAnnouncements',
    label: 'System Announcements',
    description:
      'Receive workspace-wide policy updates and retention notices.',
  },
];

export function ProfilePreferencesTab() {
  const dispatch = useAppDispatch();
  const { mode: themeMode, setMode: setThemeMode } = useTheme();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const authAccount = useAppSelector(selectCurrentAuthAccount);
  const employees = useAppSelector((s) => s.employees.employees);
  const permissions = useAppSelector(selectCurrentPermissions);

  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [fullName, setFullName] = useState(currentUser.fullName);
  const [phone, setPhone] = useState(currentUser.phone ?? '');

  const supervisor = currentUser.supervisorEmployeeId
    ? employees.find((e) => e.id === currentUser.supervisorEmployeeId)
    : undefined;

  const handleTogglePreference = (key: keyof NotificationPreferences) => {
    const nextPrefs: NotificationPreferences = {
      ...currentUser.notificationPreferences,
      [key]: !currentUser.notificationPreferences[key],
    };

    dispatch(
      updateNotificationPreferences({
        employeeId: currentUser.id,
        prefs: nextPrefs,
      })
    );
    setSavedToast('Notification preferences updated.');
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    dispatch(
      updateEmployeeProfile({
        employeeId: currentUser.id,
        updates: { fullName: fullName.trim(), phone },
      })
    );
    dispatch(
      appendAuditLog({
        actorId: currentUser.id,
        action: 'PERSONAL_PROFILE_UPDATED',
        targetCollection: 'employees',
        targetId: currentUser.id,
        newValue: `${fullName.trim()}`,
      })
    );
    setEditingProfile(false);
    setSavedToast('Personal profile updated.');
  };

  return (
    <div className="space-y-6">
      {/* Personal Profile Section */}
      <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Personal Profile
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Your employee details and reporting structure in{' '}
              {workspace.companyName}.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <StatusDot status={currentUser.accountStatus} />
            {!editingProfile && (
              <Button
                variant="secondary"
                size="sm"
                icon={<Edit3 className="h-3.5 w-3.5" />}
                onClick={() => {
                  setFullName(currentUser.fullName);
                  setPhone(currentUser.phone ?? '');
                  setEditingProfile(true);
                }}
              >
                Edit
              </Button>
            )}
          </div>
        </div>

        {editingProfile ? (
          <form onSubmit={handleSaveProfile} className="max-w-lg space-y-4">
            <Input
              label="Full Name"
              required
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
            <Input
              label="Phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setEditingProfile(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm">
                Save Changes
              </Button>
            </div>
          </form>
        ) : (
          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-xs font-medium text-[var(--text-muted)]">
                Full Name
              </dt>
              <dd className="mt-1 font-medium text-[var(--text-primary)]">
                {currentUser.fullName}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--text-muted)]">
                Email
              </dt>
              <dd className="mt-1 flex items-center gap-1.5 text-[var(--text-primary)]">
                <Mail className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                {currentUser.email}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--text-muted)]">
                Phone
              </dt>
              <dd className="mt-1 flex items-center gap-1.5 text-[var(--text-primary)]">
                <Phone className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                {currentUser.phone ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--text-muted)]">
                Department
              </dt>
              <dd className="mt-1 text-[var(--text-primary)]">
                {currentUser.department ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--text-muted)]">
                Designation
              </dt>
              <dd className="mt-1 text-[var(--text-primary)]">
                {currentUser.designation ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--text-muted)]">
                Reporting Manager
              </dt>
              <dd className="mt-1 text-[var(--text-primary)]">
                {supervisor ? supervisor.fullName : 'Top-level (None)'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--text-muted)]">
                Access Tier
              </dt>
              <dd className="mt-1">
                {permissions.isWorkspaceOwner ? (
                  <StatusDot status="Workspace Owner" tone="qualified" />
                ) : (
                  <StatusDot
                    status={`${permissions.specialAuthorities.length} Special Authorities`}
                    tone="new"
                  />
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--text-muted)]">
                Member Since
              </dt>
              <dd className="mt-1 text-[var(--text-secondary)] tabular-nums">
                {formatDateTime(currentUser.createdAt, workspace.timeZone)}
              </dd>
            </div>
          </dl>
        )}
      </section>

      {/* Appearance Section */}
      <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Appearance
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Choose how the CRM looks for your account. System follows your
              device setting.
            </p>
          </div>

          <div
            role="radiogroup"
            aria-label="Appearance theme"
            className="inline-flex rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-1"
          >
            {(
              [
                { value: 'light', label: 'Light', icon: Sun },
                { value: 'dark', label: 'Dark', icon: Moon },
                { value: 'system', label: 'System', icon: Monitor },
              ] as Array<{
                value: ThemeMode;
                label: string;
                icon: React.ComponentType<{ className?: string }>;
              }>
            ).map((opt) => {
              const Icon = opt.icon;
              const active = themeMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setThemeMode(opt.value);
                    setSavedToast(`Theme set to ${opt.label}.`);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Notification Preferences Section */}
      <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Notification Preferences
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Customize alert categories for {currentUser.fullName}. Changes
              take effect immediately.
            </p>
          </div>

          {savedToast && (
            <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--status-won)]/30 bg-[var(--status-won)]/10 px-2.5 py-1 text-xs font-medium text-[var(--status-won)]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {savedToast}
            </span>
          )}
        </div>

        <div className="divide-y divide-[var(--border)]">
          {PREFERENCE_ITEMS.map((item) => {
            const enabled = currentUser.notificationPreferences[item.key];
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 py-3.5 first:pt-0"
              >
                <div>
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    {item.label}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {item.description}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={item.label}
                  onClick={() => handleTogglePreference(item.key)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-[var(--duration-fast)] ${
                    enabled
                      ? 'bg-[var(--accent)]'
                      : 'bg-[var(--border-strong)]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform duration-[var(--duration-fast)] ${
                      enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}

          {/* Critical Security Alerts — Locked ON */}
          <div className="flex items-center justify-between gap-4 pt-4">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-lost)]" />
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    Critical Security &amp; Governance Alerts
                  </p>
                  <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-2 py-0.5 text-[11px] font-medium text-[var(--status-lost)]">
                    <Lock className="h-3 w-3" />
                    Locked ON
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  SecurityAlert, PermissionChanged, and AccountChanged notices
                  cannot be disabled.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={true}
              disabled
              aria-label="Critical Security Alerts (Locked ON)"
              className="relative inline-flex h-6 w-11 shrink-0 cursor-not-allowed rounded-full border-2 border-transparent bg-[var(--status-lost)] opacity-70"
            >
              <span className="pointer-events-none inline-block h-5 w-5 translate-x-5 transform rounded-full bg-white shadow-xs" />
            </button>
          </div>
        </div>
      </section>

      {/* Collapsible Advanced / Technical Identity Section */}
      <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
        <button
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          aria-expanded={showAdvanced}
          className="flex w-full items-center justify-between px-6 py-4 text-left transition-colors hover:bg-[var(--surface-subtle)] cursor-pointer"
        >
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Advanced — Account &amp; Session Details
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Employee ID, decoupled AuthAccount status, and login telemetry.
            </p>
          </div>
          {showAdvanced ? (
            <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
          ) : (
            <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
          )}
        </button>

        {showAdvanced && (
          <div className="border-t border-[var(--border)] px-6 py-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Credential Status
              </span>
              <StatusDot status={authAccount?.status ?? 'Unknown'} />
            </div>

            {authAccount ? (
              <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <dt className="text-xs font-medium text-[var(--text-muted)]">
                    Employee ID
                  </dt>
                  <dd className="mt-1 font-mono text-xs text-[var(--text-primary)]">
                    {currentUser.id}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-[var(--text-muted)]">
                    Auth Account ID
                  </dt>
                  <dd className="mt-1 font-mono text-xs text-[var(--text-primary)]">
                    {authAccount.id}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-[var(--text-muted)]">
                    Login Email
                  </dt>
                  <dd className="mt-1 text-xs text-[var(--text-primary)]">
                    {authAccount.email}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-[var(--text-muted)]">
                    Last Login At
                  </dt>
                  <dd className="mt-1 text-xs font-medium text-[var(--text-primary)] tabular-nums">
                    {formatDateTime(
                      authAccount.lastLoginAt,
                      workspace.timeZone
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-[var(--text-muted)]">
                    Password Updated
                  </dt>
                  <dd className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
                    {formatDateTime(
                      authAccount.passwordUpdatedAt,
                      workspace.timeZone
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-[var(--text-muted)]">
                    Failed Login Attempts
                  </dt>
                  <dd className="mt-1 text-xs text-[var(--text-primary)] tabular-nums">
                    {authAccount.failedLoginAttempts}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-[var(--text-muted)]">
                    Account Created
                  </dt>
                  <dd className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
                    {formatDateTime(authAccount.createdAt, workspace.timeZone)}
                  </dd>
                </div>
                {authAccount.activationExpiresAt && (
                  <div>
                    <dt className="text-xs font-medium text-[var(--text-muted)]">
                      Activation Link Expires At
                    </dt>
                    <dd className="mt-1 text-xs text-[var(--status-proposal)] tabular-nums">
                      {formatDateTime(
                        authAccount.activationExpiresAt,
                        workspace.timeZone
                      )}
                    </dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">
                No linked AuthAccount record found for this employee.
              </p>
            )}

            <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--text-secondary)]">
              <span className="font-medium text-[var(--text-primary)]">
                Decoupled Architecture:
              </span>{' '}
              Credential state (<span className="font-mono">auth_accounts</span>
              ) is isolated from CRM profile metadata (
              <span className="font-mono">employees</span>) so account
              suspension does not alter historical record ownership.
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
