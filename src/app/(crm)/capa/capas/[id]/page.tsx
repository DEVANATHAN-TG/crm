'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  History,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import {
  capaApi,
  CapaDetailResponse,
  CapaEffectivenessResult,
  CapaRootCauseCategory,
  CapaStatus,
} from '@/lib/api/capa';
import { ApiError } from '@/lib/api/client';
import { useAppSelector } from '@/store/hooks';
import {
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { useMutationFeedback } from '@/hooks/useMutationFeedback';
import { formatDateTime } from '@/lib/formatters';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Input, Select } from '@/components/ui';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { CapaActionCard } from '@/components/capa/CapaActionCard';
import {
  CAPA_NEXT_STATUS,
  CAPA_PIPELINE_STAGES,
  CAPA_STATUS_LABELS,
  categoryLabel,
  ROOT_CAUSE_CATEGORIES,
  severityBadgeClasses,
  statusBadgeClasses,
} from '@/components/capa/capaHelpers';

export default function CapaDetailPage() {
  const params = useParams<{ id: string }>();
  const capaId = params?.id ?? '';
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const { employees } = useEmployeeOptions();
  const { bannerError, clearBannerError, reportError, reportSuccess } =
    useMutationFeedback();

  const canView = hasAction(permissions, 'Capa', 'View');
  const canEdit = hasAction(permissions, 'Capa', 'Edit');

  const [detail, setDetail] = useState<CapaDetailResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isForbidden, setIsForbidden] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Editable Problem / Root Cause / Effectiveness fields
  const [problemStatement, setProblemStatement] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [rootCauseCategory, setRootCauseCategory] = useState<string>('');
  const [verificationDays, setVerificationDays] = useState(30);
  const [effectivenessResult, setEffectivenessResult] = useState<string>('');
  const [effectivenessNotes, setEffectivenessNotes] = useState('');
  const [cancelReason, setCancelReason] = useState('');

  const loadDetail = useCallback(() => {
    if (!canView || !capaId) return;
    setIsLoading(true);
    capaApi
      .getCapaDetail(capaId)
      .then((res) => {
        setDetail(res);
        setProblemStatement(res.capa.problemStatement ?? '');
        setRootCause(res.capa.rootCause ?? '');
        setRootCauseCategory(res.capa.rootCauseCategory ?? '');
        setEffectivenessResult(res.capa.effectivenessCheck.result ?? '');
        setEffectivenessNotes(res.capa.effectivenessCheck.notes ?? '');
        setIsForbidden(false);
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 403) {
          setIsForbidden(true);
        } else {
          reportError(err, 'Failed to load CAPA details.');
        }
      })
      .finally(() => setIsLoading(false));
  }, [canView, capaId, reportError]);

  useEffect(() => {
    const id = requestAnimationFrame(() => loadDetail());
    return () => cancelAnimationFrame(id);
  }, [loadDetail]);

  if (!canView || isForbidden) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-lost)]/10 text-[var(--status-lost)]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          Access Restricted
        </h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          You do not have permission to view this CAPA.
        </p>
      </div>
    );
  }

  if (isLoading || !detail) {
    return (
      <div className="space-y-4 p-4">
        <div className="h-8 w-64 animate-pulse rounded bg-[var(--surface-subtle)]" />
        <div className="h-44 w-full animate-pulse rounded-xl bg-[var(--surface-subtle)]" />
      </div>
    );
  }

  const { capa, issues, affectedCompanies, actions, histories } = detail;
  const isTerminal = capa.status === 'Closed' || capa.status === 'Cancelled';
  const nextStatuses = CAPA_NEXT_STATUS[capa.status] ?? [];
  const currentStageIndex = CAPA_PIPELINE_STAGES.indexOf(capa.status);

  const handleSaveFields = async () => {
    setIsSaving(true);
    clearBannerError();
    try {
      await capaApi.updateCapa(capa.id, {
        problemStatement: problemStatement.trim(),
        rootCause: rootCause.trim() || null,
        rootCauseCategory:
          (rootCauseCategory as CapaRootCauseCategory) || null,
        effectivenessCheck: {
          result: (effectivenessResult as CapaEffectivenessResult) || null,
          notes: effectivenessNotes.trim() || null,
        },
        expectedVersion: capa.version,
      });
      reportSuccess('CAPA saved');
      loadDetail();
    } catch (err) {
      reportError(err, 'Failed to save CAPA.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTransition = async (target: CapaStatus) => {
    setIsSaving(true);
    clearBannerError();
    try {
      await capaApi.updateCapa(capa.id, {
        status: target,
        rootCause: rootCause.trim() || null,
        rootCauseCategory:
          (rootCauseCategory as CapaRootCauseCategory) || null,
        verificationDays:
          target === 'Verification' ? verificationDays : undefined,
        effectivenessCheck: {
          result: (effectivenessResult as CapaEffectivenessResult) || null,
          notes: effectivenessNotes.trim() || null,
        },
        reason: target === 'Cancelled' ? cancelReason.trim() : undefined,
        expectedVersion: capa.version,
      });
      reportSuccess(`CAPA moved to ${CAPA_STATUS_LABELS[target]}`);
      setCancelReason('');
      loadDetail();
    } catch (err) {
      reportError(err, 'Status transition failed.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ErrorBoundary>
      <div className="space-y-5">
        <PageHeader
          title={`${capa.capaNumber} — ${capa.title}`}
          subtitle={`${capa.serviceType} · ${categoryLabel(capa.category)} · Owner: ${
            capa.ownerName ?? '—'
          }`}
          secondarySlot={
            <div className="flex items-center gap-2">
              {capa.recurrenceCount > 0 && (
                <span className="rounded-full border border-red-200 bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                  Recurred x{capa.recurrenceCount}
                </span>
              )}
              <Link href="/capa?tab=capas">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<ArrowLeft className="h-3.5 w-3.5" />}
                >
                  Back
                </Button>
              </Link>
              <Button
                variant="secondary"
                size="sm"
                icon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={loadDetail}
              >
                Refresh
              </Button>
            </div>
          }
        />

        {bannerError && (
          <div className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{bannerError}</span>
          </div>
        )}

        {/* Status Pipeline Header */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {CAPA_PIPELINE_STAGES.map((stage, idx) => {
              const isCurrent = capa.status === stage;
              const isCompleted =
                currentStageIndex !== -1 && idx < currentStageIndex;
              return (
                <React.Fragment key={stage}>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                      isCurrent
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                        : isCompleted
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)]'
                    }`}
                  >
                    {CAPA_STATUS_LABELS[stage]}
                  </span>
                  {idx < CAPA_PIPELINE_STAGES.length - 1 && (
                    <span className="text-xs text-[var(--text-muted)]">›</span>
                  )}
                </React.Fragment>
              );
            })}
            <span
              className={`ml-2 rounded-full border px-2 py-0.5 text-[10px] font-medium ${severityBadgeClasses(
                capa.severity
              )}`}
            >
              {capa.severity}
            </span>
          </div>

          {canEdit && nextStatuses.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
              {nextStatuses
                .filter((st) => st !== 'Cancelled')
                .map((target) => (
                  <Button
                    key={target}
                    size="sm"
                    variant="primary"
                    loading={isSaving}
                    onClick={() => handleTransition(target)}
                  >
                    Move to {CAPA_STATUS_LABELS[target]}
                  </Button>
                ))}
              {nextStatuses.includes('Cancelled') && (
                <div className="ml-auto flex items-center gap-2">
                  <Input
                    id="capa-cancel-reason"
                    name="cancelReason"
                    placeholder="Cancel reason..."
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!cancelReason.trim()}
                    loading={isSaving}
                    onClick={() => handleTransition('Cancelled')}
                  >
                    Cancel CAPA
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Problem & Root Cause */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Problem &amp; Root Cause
            </h3>
            {canEdit && !isTerminal && (
              <Button
                size="sm"
                variant="secondary"
                loading={isSaving}
                onClick={handleSaveFields}
              >
                Save Changes
              </Button>
            )}
          </div>

          <div>
            <label
              htmlFor="capa-detail-problem"
              className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Problem Statement
            </label>
            <textarea
              id="capa-detail-problem"
              name="problemStatement"
              rows={3}
              disabled={!canEdit || isTerminal}
              value={problemStatement}
              onChange={(e) => setProblemStatement(e.target.value)}
              className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              id="capa-root-cause-cat"
              name="rootCauseCategory"
              label="Root Cause Category"
              disabled={!canEdit || isTerminal}
              value={rootCauseCategory}
              onChange={(e) => setRootCauseCategory(e.target.value)}
            >
              <option value="">Select category...</option>
              {ROOT_CAUSE_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </Select>
            <div className="sm:col-span-2">
              <label
                htmlFor="capa-root-cause"
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Root Cause Analysis
              </label>
              <textarea
                id="capa-root-cause"
                name="rootCause"
                rows={2}
                disabled={!canEdit || isTerminal}
                value={rootCause}
                onChange={(e) => setRootCause(e.target.value)}
                placeholder="Document root cause findings..."
                className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
              />
            </div>
          </div>
        </div>

        {/* Corrective & Preventive Actions */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <CapaActionCard
            capaId={capa.id}
            actionType="Corrective"
            actions={actions.Corrective}
            employees={employees}
            timeZone={workspace.timeZone}
            canEdit={canEdit}
            isTerminal={isTerminal}
            currentUserId={currentUser.id}
            onChanged={loadDetail}
            onError={reportError}
            onSuccess={reportSuccess}
          />
          <CapaActionCard
            capaId={capa.id}
            actionType="Preventive"
            actions={actions.Preventive}
            employees={employees}
            timeZone={workspace.timeZone}
            canEdit={canEdit}
            isTerminal={isTerminal}
            currentUserId={currentUser.id}
            onChanged={loadDetail}
            onError={reportError}
            onSuccess={reportSuccess}
          />
        </div>

        {/* Effectiveness Check */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Effectiveness Check
            </h3>
            {capa.effectivenessCheck.dueAt && (
              <span className="text-xs text-[var(--text-muted)]">
                Window due:{' '}
                {formatDateTime(capa.effectivenessCheck.dueAt, workspace.timeZone)}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              id="capa-verification-days"
              name="verificationDays"
              type="number"
              min={1}
              max={365}
              label="Verification Window (days)"
              disabled={!canEdit || isTerminal}
              value={String(verificationDays)}
              onChange={(e) =>
                setVerificationDays(Math.max(1, Number(e.target.value) || 30))
              }
            />
            <Select
              id="capa-effectiveness-result"
              name="effectivenessResult"
              label="Verification Result"
              disabled={!canEdit || isTerminal}
              value={effectivenessResult}
              onChange={(e) => setEffectivenessResult(e.target.value)}
            >
              <option value="">Pending verification</option>
              <option value="Effective">Effective</option>
              <option value="NotEffective">Not Effective</option>
            </Select>
            <Input
              id="capa-effectiveness-notes"
              name="effectivenessNotes"
              label="Verification Notes"
              disabled={!canEdit || isTerminal}
              value={effectivenessNotes}
              onChange={(e) => setEffectivenessNotes(e.target.value)}
              placeholder="Required when closing CAPA"
            />
          </div>
        </div>

        {/* Affected Clients & Linked Issues */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Affected Clients ({affectedCompanies.length}) &amp; Linked Issues ({issues.length})
          </h3>
          {issues.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No support issues linked to this CAPA yet.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {issues.map((issue) => (
                <div
                  key={issue.id}
                  className="flex items-center justify-between gap-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/capa/issues/${issue.id}`}
                      className="font-medium text-[var(--accent)] hover:underline"
                    >
                      {issue.issueNumber} — {issue.title}
                    </Link>
                    <p className="text-[var(--text-muted)]">{issue.companyName}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusBadgeClasses(
                      issue.status
                    )}`}
                  >
                    {issue.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* History Timeline */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[var(--text-muted)]" />
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              History Timeline
            </h3>
          </div>
          {histories.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No history events yet.</p>
          ) : (
            <div className="space-y-2">
              {histories.map((h) => (
                <div
                  key={h.id}
                  className="flex items-start justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)]/50 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium text-[var(--text-primary)]">
                      {h.eventType}
                    </p>
                    <p className="text-[var(--text-muted)]">
                      by {h.actorName ?? 'User'}
                    </p>
                  </div>
                  <span className="shrink-0 text-[var(--text-muted)]">
                    {formatDateTime(h.createdAt, workspace.timeZone)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ErrorBoundary>
  );
}
