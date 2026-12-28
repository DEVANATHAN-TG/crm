'use client';

import React, { useCallback, useEffect, useState } from 'react';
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
} from '@/store/rbac';
import { setWorkspace } from '@/store/slices/workspaceSlice';
import { settingsApi, WorkspaceSettingsDto } from '@/lib/api/settings';
import { ApiError } from '@/lib/api/client';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { Button, Input, Select } from '@/components/ui';
import { Modal } from '@/components/shared/Modal';

const CURRENCY_OPTIONS = [
  { value: 'INR', label: 'INR — Indian Rupee (₹)' },
  { value: 'USD', label: 'USD — US Dollar ($)' },
  { value: 'EUR', label: 'EUR — Euro (€)' },
  { value: 'GBP', label: 'GBP — British Pound (£)' },
];

const TIMEZONE_OPTIONS = [
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST, UTC+05:30)' },
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { value: 'America/New_York', label: 'America/New_York (EST/EDT)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
];

export function WorkspaceConfigTab() {
  const dispatch = useAppDispatch();
  const storeWorkspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);
  const { employees: employeeOptions } = useEmployeeOptions();

  const canEditWorkspace =
    hasAuthority(permissions, 'Manage Workspace Settings') ||
    hasAction(permissions, 'Settings', 'Configure') ||
    hasAction(permissions, 'Settings', 'Edit');

  const [wsData, setWsData] = useState<WorkspaceSettingsDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const [draft, setDraft] = useState<{
    companyName?: string;
    currencyCode?: string;
    timeZone?: string;
    leadSources?: string[];
    serviceTypes?: string[];
    leadIntakeEmployeeId?: string;
  }>({});
  const [newSource, setNewSource] = useState('');
  const [newServiceType, setNewServiceType] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [copiedSlug, setCopiedSlug] = useState(false);
  const [confirmCurrencyModalOpen, setConfirmCurrencyModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const [rotatedKeyDialog, setRotatedKeyDialog] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const reload = useCallback(() => {
    setIsLoading(true);
    setLoadError(null);
    setIsForbidden(false);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;

    settingsApi
      .getWorkspace()
      .then((dto) => {
        if (!active) return;
        setWsData(dto);
        setDraft({});
        dispatch(
          setWorkspace({
            id: dto.id,
            slug: dto.slug,
            companyName: dto.companyName,
            logoUrl: dto.logo,
            currencyCode: dto.currencyCode,
            timeZone: dto.timeZone,
            ownerEmployeeId: storeWorkspace.ownerEmployeeId,
            leadSources: dto.leadSources,
            serviceTypes: dto.serviceTypes ?? [],
            leadWebhookKeyMasked: dto.hasWebhookKey ? 'Configured (hidden)' : undefined,
          })
        );
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          if (err.status === 403) {
            setIsForbidden(true);
          } else {
            setLoadError(err.message);
          }
        } else {
          setLoadError('Failed to load workspace settings.');
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadTick, dispatch]);

  if (isForbidden) {
    return (
      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--status-lost)]/10 text-[var(--status-lost)]">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
          Access Restricted
        </h2>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          You do not have permission to view workspace settings.
        </p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-64 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]" />
        <div className="h-20 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]" />
      </div>
    );
  }

  if (loadError || !wsData) {
    return (
      <div className="rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 p-6 text-center">
        <AlertTriangle className="mx-auto h-6 w-6 text-[var(--status-lost)]" />
        <p className="mt-2 text-sm text-[var(--status-lost)]">
          {loadError ?? 'Workspace settings unavailable.'}
        </p>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="mt-3"
          onClick={reload}
          icon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          Retry
        </Button>
      </div>
    );
  }

  const companyName = draft.companyName ?? wsData.companyName;
  const currencyCode = draft.currencyCode ?? wsData.currencyCode;
  const timeZone = draft.timeZone ?? wsData.timeZone;
  const leadSources = draft.leadSources ?? wsData.leadSources;
  const serviceTypes = draft.serviceTypes ?? wsData.serviceTypes ?? [];
  const leadIntakeEmployeeId =
    draft.leadIntakeEmployeeId ??
    wsData.leadIntakeEmployeeId ??
    storeWorkspace.ownerEmployeeId;

  const currencyChanged = currencyCode !== wsData.currencyCode;
  const hasChanges =
    companyName.trim() !== wsData.companyName ||
    currencyChanged ||
    timeZone !== wsData.timeZone ||
    leadIntakeEmployeeId !== (wsData.leadIntakeEmployeeId ?? '') ||
    draft.leadSources !== undefined ||
    draft.serviceTypes !== undefined;

  const handleAddServiceType = () => {
    const trimmed = newServiceType.trim().slice(0, 30);
    if (!trimmed || !canEditWorkspace) return;
    if (serviceTypes.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setNewServiceType('');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      serviceTypes: [...(prev.serviceTypes ?? wsData.serviceTypes ?? []), trimmed],
    }));
    setNewServiceType('');
    setFeedback(null);
  };

  const handleRemoveServiceType = (st: string) => {
    if (!canEditWorkspace || serviceTypes.length <= 1) return;
    setDraft((prev) => ({
      ...prev,
      serviceTypes: (prev.serviceTypes ?? wsData.serviceTypes ?? []).filter(
        (s) => s !== st
      ),
    }));
    setFeedback(null);
  };

  const handleAddSource = () => {
    const trimmed = newSource.trim();
    if (!trimmed || !canEditWorkspace) return;
    if (leadSources.includes(trimmed)) {
      setNewSource('');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      leadSources: [...(prev.leadSources ?? wsData.leadSources), trimmed],
    }));
    setNewSource('');
    setFeedback(null);
  };

  const handleRemoveSource = (src: string) => {
    if (!canEditWorkspace) return;
    setDraft((prev) => ({
      ...prev,
      leadSources: (prev.leadSources ?? wsData.leadSources).filter(
        (s) => s !== src
      ),
    }));
    setFeedback(null);
  };

  const persistWorkspace = async (confirmCurrencyChange: boolean) => {
    setIsSaving(true);
    setFeedback(null);
    try {
      const updated = await settingsApi.updateWorkspace({
        companyName: companyName.trim(),
        currencyCode,
        timeZone,
        leadSources,
        serviceTypes,
        leadIntakeEmployeeId,
        confirmCurrencyChange: confirmCurrencyChange ? true : undefined,
      });

      setWsData(updated);
      setDraft({});
      setConfirmCurrencyModalOpen(false);
      dispatch(
        setWorkspace({
          id: updated.id,
          slug: updated.slug,
          companyName: updated.companyName,
          logoUrl: updated.logo,
          currencyCode: updated.currencyCode,
          timeZone: updated.timeZone,
          ownerEmployeeId: storeWorkspace.ownerEmployeeId,
          leadSources: updated.leadSources,
          serviceTypes: updated.serviceTypes ?? [],
          leadWebhookKeyMasked: updated.hasWebhookKey
            ? 'Configured (hidden)'
            : undefined,
        })
      );
      setFeedback({
        type: 'success',
        message: 'Workspace settings saved.',
      });
    } catch (err) {
      setConfirmCurrencyModalOpen(false);
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : 'Failed to save workspace settings.',
      });
    } finally {
      setIsSaving(false);
    }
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

    if (currencyChanged) {
      setConfirmCurrencyModalOpen(true);
      return;
    }

    void persistWorkspace(false);
  };

  const handleRotateWebhook = async () => {
    if (!canEditWorkspace) return;
    setIsRotating(true);
    setFeedback(null);
    try {
      const res = await settingsApi.rotateLeadKey();
      setRotatedKeyDialog(res.webhookKey);
      setCopiedKey(false);
      setWsData((prev) => (prev ? { ...prev, hasWebhookKey: true } : prev));
      setFeedback({
        type: 'success',
        message: 'Lead webhook key rotated. Copy the new key from the dialog.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : 'Failed to rotate webhook key.',
      });
    } finally {
      setIsRotating(false);
    }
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
              authority.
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
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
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

          {employeeOptions.length > 0 && (
            <div className="sm:col-span-2">
              <Select
                id="ws-lead-intake"
                label="Default Lead Intake Employee"
                value={leadIntakeEmployeeId}
                onChange={(e) => {
                  setDraft((prev) => ({
                    ...prev,
                    leadIntakeEmployeeId: e.target.value,
                  }));
                  setFeedback(null);
                }}
                disabled={!canEditWorkspace}
                options={employeeOptions
                  .filter(
                    (emp) => emp.accountStatus === 'Active' && !emp.isArchived
                  )
                  .map((emp) => ({
                    value: emp.id,
                    label: emp.email
                      ? `${emp.fullName} (${emp.email})`
                      : emp.designation
                        ? `${emp.fullName} — ${emp.designation}`
                        : emp.fullName,
                  }))}
              />
            </div>
          )}

          {currencyChanged && (
            <div className="sm:col-span-2 flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--status-proposal)]/30 bg-[var(--status-proposal)]/10 px-3 py-2 text-xs text-[var(--text-primary)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-proposal)]" />
              <span>
                Changing the workspace currency relabels displayed deal amounts
                without performing FX conversion. You will be asked to confirm
                before saving.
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
                  {canEditWorkspace &&
                    !['Website', 'Referral', 'Manual'].includes(src) && (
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

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
              Service Types (used by CR &amp; CAPA)
            </label>
            <div className="flex flex-wrap gap-2">
              {serviceTypes.map((st) => (
                <span
                  key={st}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-primary)]"
                >
                  {st}
                  {canEditWorkspace && serviceTypes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveServiceType(st)}
                      aria-label={`Remove ${st}`}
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
                  id="ws-new-service-type"
                  type="text"
                  maxLength={30}
                  value={newServiceType}
                  onChange={(e) => setNewServiceType(e.target.value)}
                  placeholder="Add service type (max 30 chars)..."
                  wrapperClassName="flex-1"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  icon={<Plus className="h-3.5 w-3.5" />}
                  onClick={handleAddServiceType}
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
            disabled={!canEditWorkspace || !hasChanges || isSaving}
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
            disabled={!canEditWorkspace || !hasChanges || isSaving}
            icon={<Save className="h-4 w-4" />}
          >
            {isSaving ? 'Saving...' : 'Save Workspace Settings'}
          </Button>
        </div>
      </form>

      {/* Collapsible Advanced Section */}
      <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
        <button
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          aria-expanded={showAdvanced}
          className="flex w-full items-center justify-between px-6 py-4 text-left transition-colors hover:bg-[var(--surface-subtle)] cursor-pointer"
        >
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Advanced — Workspace ID, Retention TTL &amp; Webhook Key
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
                  {wsData.slug}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(wsData.slug);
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
                  Lead Webhook Key
                </span>
                {canEditWorkspace && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isRotating}
                    icon={<RefreshCw className="h-3 w-3" />}
                    onClick={() => void handleRotateWebhook()}
                  >
                    {isRotating ? 'Rotating...' : 'Rotate Key'}
                  </Button>
                )}
              </div>
              <p className="mt-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]">
                {wsData.hasWebhookKey ? 'Configured (hidden for security)' : 'Not configured'}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Currency Change Confirmation Modal */}
      <Modal
        isOpen={confirmCurrencyModalOpen}
        onClose={() => setConfirmCurrencyModalOpen(false)}
        ariaLabel="Confirm Currency Change"
        isSubmitting={isSaving}
        maxWidthClassName="max-w-md"
        panelClassName="rounded-[var(--radius-md)] p-6 shadow-[var(--shadow-popover)]"
      >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-proposal)]" />
              <div>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  Confirm Currency Change
                </h3>
                <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                  You are changing the workspace currency from{' '}
                  <strong>{wsData.currencyCode}</strong> to{' '}
                  <strong>{currencyCode}</strong>. Existing deal values will be
                  relabeled without FX conversion.
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setConfirmCurrencyModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isSaving}
                onClick={() => void persistWorkspace(true)}
              >
                {isSaving ? 'Saving...' : 'Confirm & Save'}
              </Button>
            </div>
      </Modal>

      {/* One-time Webhook Key Dialog */}
      <Modal
        isOpen={Boolean(rotatedKeyDialog)}
        onClose={() => setRotatedKeyDialog(null)}
        ariaLabel="New Lead Webhook Key"
        maxWidthClassName="max-w-md"
        panelClassName="rounded-[var(--radius-md)] p-6 shadow-[var(--shadow-popover)]"
      >
        {rotatedKeyDialog && (
          <>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              New Lead Webhook Key
            </h3>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
              Copy this key now. For security, it will never be shown again once
              you close this dialog.
            </p>
            <div className="mt-4 flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
              <span className="truncate font-mono text-[var(--text-primary)]">
                {rotatedKeyDialog}
              </span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(rotatedKeyDialog);
                  setCopiedKey(true);
                  setTimeout(() => setCopiedKey(false), 1500);
                }}
                className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {copiedKey ? (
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
            <div className="mt-5 flex justify-end">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setRotatedKeyDialog(null)}
              >
                Done
              </Button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
