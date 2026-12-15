'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Globe,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  hasAction,
  hasAuthority,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import {
  rotateWebhookKey,
  updateWorkspaceSettings,
} from '@/store/slices/workspaceSlice';
import { appendAuditLog } from '@/store/slices/crmSlice';

const CURRENCY_OPTIONS = [
  { value: 'INR', label: 'INR — Indian Rupee (₹)' },
  { value: 'USD', label: 'USD — US Dollar ($)' },
  { value: 'EUR', label: 'EUR — Euro (€)' },
] as const;

const TIMEZONE_OPTIONS = [
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST, UTC+05:30)' },
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { value: 'America/New_York', label: 'America/New_York (EST/EDT)' },
] as const;

export function WorkspaceConfigTab() {
  const dispatch = useAppDispatch();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);

  const canEditWorkspace =
    hasAuthority(permissions, 'Manage Workspace Settings') ||
    hasAction(permissions, 'Settings', 'Configure') ||
    hasAction(permissions, 'Settings', 'Edit');

  const [draft, setDraft] = useState<{
    companyName?: string;
    currencyCode?: string;
    timeZone?: string;
    leadSources?: string[];
  }>({});
  const [newSource, setNewSource] = useState('');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const companyName = draft.companyName ?? workspace.companyName;
  const currencyCode = draft.currencyCode ?? workspace.currencyCode;
  const timeZone = draft.timeZone ?? workspace.timeZone;
  const leadSources = draft.leadSources ?? workspace.leadSources;

  const currencyChanged = currencyCode !== workspace.currencyCode;
  const hasChanges =
    companyName.trim() !== workspace.companyName ||
    currencyChanged ||
    timeZone !== workspace.timeZone ||
    draft.leadSources !== undefined;

  const handleAddSource = () => {
    const trimmed = newSource.trim();
    if (!trimmed || !canEditWorkspace) return;
    if (leadSources.includes(trimmed)) {
      setNewSource('');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      leadSources: [...(prev.leadSources ?? workspace.leadSources), trimmed],
    }));
    setNewSource('');
    setFeedback(null);
  };

  const handleRemoveSource = (src: string) => {
    if (!canEditWorkspace) return;
    setDraft((prev) => ({
      ...prev,
      leadSources: (prev.leadSources ?? workspace.leadSources).filter(
        (s) => s !== src
      ),
    }));
    setFeedback(null);
  };

  const handleRotateWebhook = () => {
    if (!canEditWorkspace) return;
    const prevKey = workspace.leadWebhookKeyMasked ?? 'None';
    dispatch(rotateWebhookKey());
    dispatch(
      appendAuditLog({
        actorId: currentUser.id,
        action: 'WEBHOOK_KEY_ROTATED',
        targetCollection: 'workspaces',
        targetId: workspace.id,
        previousValue: prevKey,
        newValue: 'Rotated leadWebhookKey',
      })
    );
    setFeedback({
      type: 'success',
      message: 'Lead webhook key rotated and logged in Security Audit Logs.',
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditWorkspace) return;

    if (!companyName.trim()) {
      setFeedback({
        type: 'error',
        message: 'Organization name cannot be empty.',
      });
      return;
    }

    dispatch(
      updateWorkspaceSettings({
        companyName,
        currencyCode,
        timeZone,
        leadSources,
      })
    );
    dispatch(
      appendAuditLog({
        actorId: currentUser.id,
        action: 'WORKSPACE_SETTINGS_UPDATED',
        targetCollection: 'workspaces',
        targetId: workspace.id,
        previousValue: `${workspace.companyName} | ${workspace.currencyCode} | ${workspace.timeZone}`,
        newValue: `${companyName.trim()} | ${currencyCode} | ${timeZone}`,
      })
    );

    setDraft({});
    setFeedback({
      type: 'success',
      message:
        'Workspace settings saved and recorded in the Security Audit Logs.',
    });
  };

  return (
    <div className="space-y-6">
      {!canEditWorkspace && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Read-Only Workspace Configuration</p>
            <p className="mt-0.5 text-amber-800">
              You have view access to Settings, but modifying organization
              details requires the{' '}
              <span className="font-medium">Manage Workspace Settings</span>{' '}
              authority or{' '}
              <span className="font-medium">Settings: Configure / Edit</span>{' '}
              permission.
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main Workspace Configuration Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2"
        >
          <div className="mb-6 flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Organization &amp; Locale
                </h2>
                <p className="text-xs text-slate-500">
                  Controls workspace branding, currency formatting, and IANA
                  timestamp rendering across all modules.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="ws-company-name"
                className="block text-sm font-medium text-slate-700"
              >
                Organization Name
              </label>
              <input
                id="ws-company-name"
                type="text"
                value={companyName}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, companyName: e.target.value }));
                  setFeedback(null);
                }}
                disabled={!canEditWorkspace}
                placeholder="e.g., Acme IT Solutions"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-sm transition-colors focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="ws-slug"
                className="flex items-center gap-1.5 text-sm font-medium text-slate-700"
              >
                Workspace Slug
                <Lock className="h-3.5 w-3.5 text-slate-400" />
              </label>
              <div className="mt-1.5 flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-600">
                <span className="font-mono font-medium text-slate-800">
                  {workspace.slug}
                </span>
                <span className="ml-auto text-xs text-slate-400">
                  Immutable tenant identifier
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="ws-currency"
                className="block text-sm font-medium text-slate-700"
              >
                Default Currency (ISO 4217)
              </label>
              <select
                id="ws-currency"
                value={currencyCode}
                onChange={(e) => {
                  setDraft((prev) => ({
                    ...prev,
                    currencyCode: e.target.value,
                  }));
                  setFeedback(null);
                }}
                disabled={!canEditWorkspace}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-sm transition-colors focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
              >
                {CURRENCY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="ws-timezone"
                className="block text-sm font-medium text-slate-700"
              >
                Default Timezone (IANA)
              </label>
              <select
                id="ws-timezone"
                value={timeZone}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, timeZone: e.target.value }));
                  setFeedback(null);
                }}
                disabled={!canEditWorkspace}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-sm transition-colors focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
              >
                {TIMEZONE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {currencyChanged && (
              <div className="sm:col-span-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Changing the workspace currency relabels displayed deal
                  amounts without performing FX conversion (Rev. 4 D-10).
                </span>
              </div>
            )}
          </div>

          <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={!canEditWorkspace || !hasChanges}
              onClick={() => {
                setDraft({});
                setFeedback(null);
              }}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Reset
            </button>
            <button
              type="submit"
              disabled={!canEditWorkspace || !hasChanges}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <Save className="h-4 w-4" />
              Save Workspace Settings
            </button>
          </div>
        </form>

        {/* Security & Invite Policy Summary */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                <Clock className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900">
                48h Invite Expiry Policy
              </h3>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-600">
              New employee invitations issue a decoupled{' '}
              <span className="font-mono text-slate-800">AuthAccount</span>{' '}
              with a strict <span className="font-semibold">48-hour TTL</span>{' '}
              activation window. Unactivated invites expire automatically and
              must be re-issued from the Employees directory.
            </p>
            <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
              <div className="flex items-center justify-between">
                <span>Activation TTL</span>
                <span className="font-semibold text-slate-900">48 Hours</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between">
                <span>Notification Retention</span>
                <span className="font-semibold text-slate-900">180 Days</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <KeyRound className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Lead Webhook &amp; Sources
                </h3>
              </div>
              {canEditWorkspace && (
                <button
                  type="button"
                  onClick={handleRotateWebhook}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className="h-3 w-3" />
                  Rotate Key
                </button>
              )}
            </div>
            <div className="mt-3 space-y-2.5 text-xs">
              <div>
                <span className="text-slate-500">Webhook Key (Masked)</span>
                <p className="mt-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-slate-700">
                  {workspace.leadWebhookKeyMasked ?? 'Not configured'}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Active Lead Sources</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {leadSources.map((src) => (
                    <span
                      key={src}
                      className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700"
                    >
                      <Globe className="h-3 w-3 text-slate-400" />
                      {src}
                      {canEditWorkspace && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSource(src)}
                          aria-label={`Remove ${src}`}
                          className="ml-0.5 text-slate-400 hover:text-rose-600"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
                {canEditWorkspace && (
                  <div className="mt-2 flex gap-1.5">
                    <input
                      type="text"
                      value={newSource}
                      onChange={(e) => setNewSource(e.target.value)}
                      placeholder="Add lead source..."
                      className="flex-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-800 outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={handleAddSource}
                      className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
                    >
                      <Plus className="h-3 w-3" />
                      Add
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
