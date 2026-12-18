'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Globe,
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
import { Button, Input, Select } from '@/components/ui';

const CURRENCY_OPTIONS = [
  { value: 'INR', label: 'INR — Indian Rupee (₹)' },
  { value: 'USD', label: 'USD — US Dollar ($)' },
  { value: 'EUR', label: 'EUR — Euro (€)' },
];

const TIMEZONE_OPTIONS = [
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST, UTC+05:30)' },
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { value: 'America/New_York', label: 'America/New_York (EST/EDT)' },
];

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
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [copiedSlug, setCopiedSlug] = useState(false);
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
        <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--status-proposal)]/30 bg-[var(--status-proposal)]/10 p-4 text-sm text-[var(--text-primary)]">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-proposal)]" />
          <div>
            <p className="font-semibold">Read-Only Workspace Configuration</p>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              You have view access to Settings, but modifying organization
              details requires the{' '}
              <span className="font-medium text-[var(--text-primary)]">
                Manage Workspace Settings
              </span>{' '}
              authority or{' '}
              <span className="font-medium text-[var(--text-primary)]">
                Settings: Configure / Edit
              </span>{' '}
              permission.
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2.5 rounded-[var(--radius-md)] border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-[var(--status-won)]/30 bg-[var(--status-won)]/10 text-[var(--status-won)]'
              : 'border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 text-[var(--status-lost)]'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Organization & Locale Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-6"
      >
        <div className="mb-5 border-b border-[var(--border)] pb-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Organization &amp; Locale
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Controls workspace name, default currency formatting, and timezone
            display across all modules.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Input
              id="ws-company-name"
              label="Organization Name"
              type="text"
              value={companyName}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, companyName: e.target.value }));
                setFeedback(null);
              }}
              disabled={!canEditWorkspace}
              placeholder="e.g., Acme IT Solutions"
            />
          </div>

          <Select
            id="ws-currency"
            label="Default Currency (ISO 4217)"
            value={currencyCode}
            onChange={(e) => {
              setDraft((prev) => ({
                ...prev,
                currencyCode: e.target.value,
              }));
              setFeedback(null);
            }}
            disabled={!canEditWorkspace}
            options={CURRENCY_OPTIONS}
          />

          <Select
            id="ws-timezone"
            label="Default Timezone (IANA)"
            value={timeZone}
            onChange={(e) => {
              setDraft((prev) => ({ ...prev, timeZone: e.target.value }));
              setFeedback(null);
            }}
            disabled={!canEditWorkspace}
            options={TIMEZONE_OPTIONS}
          />

          {currencyChanged && (
            <div className="sm:col-span-2 flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--status-proposal)]/30 bg-[var(--status-proposal)]/10 px-3 py-2 text-xs text-[var(--text-primary)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-proposal)]" />
              <span>
                Changing the workspace currency relabels displayed deal amounts
                without performing FX conversion.
              </span>
            </div>
          )}

          {/* Lead Sources */}
          <div className="sm:col-span-2 pt-1">
            <label className="block text-[13px] font-medium text-[var(--text-primary)]">
              Active Lead Sources
            </label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {leadSources.map((src) => (
                <span
                  key={src}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]"
                >
                  <Globe className="h-3 w-3 text-[var(--text-muted)]" />
                  {src}
                  {canEditWorkspace && (
                    <button
                      type="button"
                      onClick={() => handleRemoveSource(src)}
                      aria-label={`Remove ${src}`}
                      className="ml-0.5 text-[var(--text-muted)] transition-colors hover:text-[var(--status-lost)] cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            {canEditWorkspace && (
              <div className="mt-2.5 flex max-w-sm gap-2">
                <Input
                  type="text"
                  value={newSource}
                  onChange={(e) => setNewSource(e.target.value)}
                  placeholder="Add lead source..."
                  wrapperClassName="flex-1"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  icon={<Plus className="h-3.5 w-3.5" />}
                  onClick={handleAddSource}
                >
                  Add
                </Button>
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-[var(--border)] pt-4">
          <Button
            type="button"
            variant="secondary"
            disabled={!canEditWorkspace || !hasChanges}
            onClick={() => {
              setDraft({});
              setFeedback(null);
            }}
          >
            Reset
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!canEditWorkspace || !hasChanges}
            icon={<Save className="h-4 w-4" />}
          >
            Save Workspace Settings
          </Button>
        </div>
      </form>

      {/* Collapsible Advanced Section (TTL, Slug, Webhook Key) */}
      <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
        <button
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          aria-expanded={showAdvanced}
          className="flex w-full items-center justify-between px-6 py-4 text-left transition-colors hover:bg-[var(--surface-subtle)] cursor-pointer"
        >
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Advanced — Tenant Slug, Retention TTL &amp; Webhook Key
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Immutable tenant identifier, invite/notification TTL policies, and
              lead webhook credentials.
            </p>
          </div>
          {showAdvanced ? (
            <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
          ) : (
            <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
          )}
        </button>

        {showAdvanced && (
          <div className="border-t border-[var(--border)] p-6 space-y-5">
            <div>
              <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                Workspace ID (used for website lead intake integration)
                <Lock className="h-3 w-3 text-[var(--text-muted)]" />
              </span>
              <div className="mt-1.5 flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-sm">
                <span className="font-mono font-medium text-[var(--text-primary)]">
                  {workspace.slug}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(workspace.slug);
                    setCopiedSlug(true);
                    setTimeout(() => setCopiedSlug(false), 1500);
                  }}
                  className="ml-auto inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {copiedSlug ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[var(--status-won)]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  Invite Activation TTL
                </p>
                <p className="mt-1 text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                  48 Hours
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Unactivated employee invites expire automatically after 48h.
                </p>
              </div>
              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  Notification Retention
                </p>
                <p className="mt-1 text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                  180 Days
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Alerts older than 180 days are automatically pruned.
                </p>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Lead Webhook Key (Masked)
                </span>
                {canEditWorkspace && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    icon={<RefreshCw className="h-3 w-3" />}
                    onClick={handleRotateWebhook}
                  >
                    Rotate Key
                  </Button>
                )}
              </div>
              <p className="mt-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]">
                {workspace.leadWebhookKeyMasked ?? 'Not configured'}
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
