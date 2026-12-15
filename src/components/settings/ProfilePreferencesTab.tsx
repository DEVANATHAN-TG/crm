'use client';

import React, { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Edit3,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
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
import { StatusBadge } from '@/components/shared/StatusBadge';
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
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const authAccount = useAppSelector(selectCurrentAuthAccount);
  const employees = useAppSelector((s) => s.employees.employees);
  const permissions = useAppSelector(selectCurrentPermissions);

  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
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
      {/* Side-by-side Employee Profile & Decoupled AuthAccount */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Employee Profile Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-start justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <UserCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Employee Profile
                </h2>
                <p className="text-xs text-slate-500">
                  HR &amp; CRM identity record (designation never grants
                  permissions)
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={currentUser.accountStatus} />
              {!editingProfile && (
                <button
                  type="button"
                  onClick={() => {
                    setFullName(currentUser.fullName);
                    setPhone(currentUser.phone ?? '');
                    setEditingProfile(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Edit3 className="h-3 w-3" />
                  Edit
                </button>
              )}
            </div>
          </div>

          {editingProfile ? (
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Phone
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingProfile(false)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Save
                </button>
              </div>
            </form>
          ) : (
            <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Full Name
                </dt>
                <dd className="mt-1 font-medium text-slate-900">
                  {currentUser.fullName}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Employee ID
                </dt>
                <dd className="mt-1 font-mono text-xs text-slate-700">
                  {currentUser.id}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Email</dt>
                <dd className="mt-1 flex items-center gap-1.5 text-slate-800">
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  {currentUser.email}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Phone</dt>
                <dd className="mt-1 flex items-center gap-1.5 text-slate-800">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  {currentUser.phone ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Department
                </dt>
                <dd className="mt-1 text-slate-800">
                  {currentUser.department ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Designation
                </dt>
                <dd className="mt-1 text-slate-800">
                  {currentUser.designation ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Reporting Manager
                </dt>
                <dd className="mt-1 text-slate-800">
                  {supervisor ? supervisor.fullName : 'Top-level (None)'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Member Since
                </dt>
                <dd className="mt-1 text-slate-800">
                  {formatDateTime(currentUser.createdAt, workspace.timeZone)}
                </dd>
              </div>
            </dl>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 text-xs">
            <span className="font-medium text-slate-500">Access Tier:</span>
            {permissions.isWorkspaceOwner ? (
              <StatusBadge status="Workspace Owner" tone="indigo" />
            ) : (
              <StatusBadge
                status={`${permissions.specialAuthorities.length} Special Authorities`}
                tone="slate"
              />
            )}
          </div>
        </div>

        {/* Decoupled AuthAccount Status Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-start justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  AuthAccount Status
                </h2>
                <p className="text-xs text-slate-500">
                  Decoupled credential lifecycle &amp; login telemetry
                </p>
              </div>
            </div>
            <StatusBadge status={authAccount?.status ?? 'Unknown'} />
          </div>

          {authAccount ? (
            <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Auth Account ID
                </dt>
                <dd className="mt-1 font-mono text-xs text-slate-700">
                  {authAccount.id}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Login Email
                </dt>
                <dd className="mt-1 text-slate-800">{authAccount.email}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Last Login At
                </dt>
                <dd className="mt-1 font-medium text-slate-900">
                  {formatDateTime(authAccount.lastLoginAt, workspace.timeZone)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Password Updated
                </dt>
                <dd className="mt-1 text-slate-800">
                  {formatDateTime(
                    authAccount.passwordUpdatedAt,
                    workspace.timeZone
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Failed Login Attempts
                </dt>
                <dd className="mt-1 text-slate-800">
                  {authAccount.failedLoginAttempts}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Account Created
                </dt>
                <dd className="mt-1 text-slate-800">
                  {formatDateTime(authAccount.createdAt, workspace.timeZone)}
                </dd>
              </div>
              {authAccount.activationExpiresAt && (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium text-slate-500">
                    Activation Link Expires At
                  </dt>
                  <dd className="mt-1 text-amber-700">
                    {formatDateTime(
                      authAccount.activationExpiresAt,
                      workspace.timeZone
                    )}
                  </dd>
                </div>
              )}
            </dl>
          ) : (
            <p className="text-sm text-slate-500">
              No linked AuthAccount record found for this employee.
            </p>
          )}

          <div className="mt-5 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs text-slate-600">
            <span className="font-semibold text-slate-800">
              Decoupled Architecture:
            </span>{' '}
            Credential state (<span className="font-mono">auth_accounts</span>)
            is isolated from CRM profile metadata (
            <span className="font-mono">employees</span>) so account suspension
            does not alter historical record ownership.
          </div>
        </div>
      </div>

      {/* Notification Preferences Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Notification Preferences
              </h2>
              <p className="text-xs text-slate-500">
                Customize alert categories for {currentUser.fullName}. Changes
                take effect immediately.
              </p>
            </div>
          </div>

          {savedToast && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {savedToast}
            </span>
          )}
        </div>

        <div className="divide-y divide-slate-100">
          {PREFERENCE_ITEMS.map((item) => {
            const enabled = currentUser.notificationPreferences[item.key];
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 py-3.5 first:pt-0"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    {item.label}
                  </p>
                  <p className="text-xs text-slate-500">{item.description}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={item.label}
                  onClick={() => handleTogglePreference(item.key)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ${
                    enabled ? 'bg-indigo-600' : 'bg-slate-200'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition-transform ${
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
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-slate-900">
                    Critical Security &amp; Governance Alerts
                  </p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">
                    <Lock className="h-3 w-3" />
                    Locked ON
                  </span>
                </div>
                <p className="text-xs text-slate-500">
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
              className="relative inline-flex h-6 w-11 shrink-0 cursor-not-allowed rounded-full border-2 border-transparent bg-rose-600 opacity-75"
            >
              <span className="pointer-events-none inline-block h-5 w-5 translate-x-5 transform rounded-full bg-white shadow ring-0" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
