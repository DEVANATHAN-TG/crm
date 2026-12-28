'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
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
import { selectCurrentPermissions, selectCurrentUser } from '@/store/rbac';
import { upsertCurrentEmployee } from '@/store/slices/employeeSlice';
import { settingsApi } from '@/lib/api/settings';
import { mapBackendEmployee } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/client';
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
    key: 'capaAlerts',
    label: 'CR & CAPA Updates',
    description:
      'Receive alerts for client issues, change requests, and CAPA actions.',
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
  const permissions = useAppSelector(selectCurrentPermissions);

  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [fullName, setFullName] = useState(currentUser.fullName);
  const [phone, setPhone] = useState(currentUser.phone ?? '');

  useEffect(() => {
    let active = true;

    settingsApi
      .getProfile()
      .then((dto) => {
        if (!active) return;
        const mapped = mapBackendEmployee(dto);
        dispatch(upsertCurrentEmployee(mapped));
        setFullName(mapped.fullName);
        setPhone(mapped.phone ?? '');
      })
      .catch((err) => {
        if (!active) return;
        setFeedback({
          type: 'error',
          message:
            err instanceof ApiError
              ? err.message
              : 'Failed to load profile.',
        });
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [dispatch]);

  const handleTogglePreference = async (key: keyof NotificationPreferences) => {
    const nextPrefs: NotificationPreferences = {
      ...currentUser.notificationPreferences,
      [key]: !currentUser.notificationPreferences[key],
    };

    setFeedback(null);
    try {
      const updated = await settingsApi.updateProfile({
        notificationPreferences: nextPrefs,
      });
      dispatch(upsertCurrentEmployee(mapBackendEmployee(updated)));
      setFeedback({
        type: 'success',
        message: 'Notification preferences updated.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : 'Failed to update notification preferences.',
      });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;

    setIsSaving(true);
    setFeedback(null);
    try {
      const updated = await settingsApi.updateProfile({
        fullName: fullName.trim(),
        phone: phone.trim() || null,
      });
      dispatch(upsertCurrentEmployee(mapBackendEmployee(updated)));
      setEditingProfile(false);
      setFeedback({
        type: 'success',
        message: 'Personal profile updated.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : 'Failed to update profile.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-52 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]" />
        <div className="h-64 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-[var(--radius-md)] border px-4 py-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-[var(--status-won)]/30 bg-[var(--status-won)]/10 text-[var(--status-won)]'
              : 'border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 text-[var(--status-lost)]'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Personal Profile Section */}
      <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Personal Profile
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Your employee details in {workspace.companyName}. Email,
              department, and designation can only be changed by an admin.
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
                type="button"
                onClick={() => setEditingProfile(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={isSaving}
              >
                {isSaving ? 'Saving...' : 'Save Changes'}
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
                    setFeedback({
                      type: 'success',
                      message: `Theme set to ${opt.label}.`,
                    });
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
        <div className="mb-5 border-b border-[var(--border)] pb-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Notification Preferences
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Customize alert categories for {currentUser.fullName}. Changes take
            effect immediately.
          </p>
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
                  onClick={() => void handleTogglePreference(item.key)}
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
              aria-label="Critical Security Alerts (locked on)"
              disabled
              className="relative inline-flex h-6 w-11 shrink-0 cursor-not-allowed rounded-full border-2 border-transparent bg-[var(--status-lost)] opacity-70"
            >
              <span className="pointer-events-none inline-block h-5 w-5 translate-x-5 transform rounded-full bg-white shadow-xs" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
