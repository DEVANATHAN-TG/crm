'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  Link2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Unlink,
} from 'lucide-react';
import {
  capaApi,
  CapaDto,
  SupportIssueDto,
  SupportIssueStatus,
} from '@/lib/api/capa';
import { ApiError } from '@/lib/api/client';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import { useMutationFeedback } from '@/hooks/useMutationFeedback';
import { formatDateTime } from '@/lib/formatters';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Select } from '@/components/ui';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { CapaFormModal } from '@/components/capa/CapaFormModal';
import {
  categoryLabel,
  changeTypeLabel,
  CR_STATUS_TRANSITIONS,
  ISSUE_STATUS_TRANSITIONS,
  severityBadgeClasses,
  statusBadgeClasses,
} from '@/components/capa/capaHelpers';

export default function IssueDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const issueId = params?.id ?? '';
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);
  const { bannerError, clearBannerError, reportError, reportSuccess } =
    useMutationFeedback();

  const canView = hasAction(permissions, 'Capa', 'View');
  const canEdit = hasAction(permissions, 'Capa', 'Edit');
  const canCreate = hasAction(permissions, 'Capa', 'Create');

  const [issue, setIssue] = useState<SupportIssueDto | null>(null);
  const [availableCapas, setAvailableCapas] = useState<CapaDto[]>([]);
  const [selectedCapaId, setSelectedCapaId] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isForbidden, setIsForbidden] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [capaModalOpen, setCapaModalOpen] = useState(false);

  const loadIssue = useCallback(() => {
    if (!canView || !issueId) return;
    setIsLoading(true);
    capaApi
      .getIssue(issueId)
      .then((doc) => {
        setIssue(doc);
        setResolutionNotes(doc.resolutionNotes ?? '');
        setRejectionReason(doc.rejectionReason ?? '');
        setIsForbidden(false);
        if (doc.requestType === 'Issue' && doc.category) {
          return capaApi.listCapas({
            page: 1,
            limit: 50,
            category: doc.category,
          });
        }
        return null;
      })
      .then((res) => {
        if (!res) return;
        setAvailableCapas(
          (res.data ?? []).filter((c) => c.status !== 'Cancelled')
        );
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 403) {
          setIsForbidden(true);
        } else {
          reportError(err, 'Failed to load record.');
        }
      })
      .finally(() => setIsLoading(false));
  }, [canView, issueId, reportError]);

  useEffect(() => {
    const id = requestAnimationFrame(() => loadIssue());
    return () => cancelAnimationFrame(id);
  }, [loadIssue]);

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
          You do not have permission to view this record.
        </p>
      </div>
    );
  }

  if (isLoading || !issue) {
    return (
      <div className="space-y-4 p-4">
        <div className="h-8 w-64 animate-pulse rounded bg-[var(--surface-subtle)]" />
        <div className="h-40 w-full animate-pulse rounded-xl bg-[var(--surface-subtle)]" />
      </div>
    );
  }

  const isIssue = issue.requestType === 'Issue';
  const nextStatuses = isIssue
    ? (ISSUE_STATUS_TRANSITIONS[issue.status] ?? [])
    : (CR_STATUS_TRANSITIONS[issue.status] ?? []);

  const handleTransition = async (nextStatus: SupportIssueStatus) => {
    setIsSaving(true);
    clearBannerError();
    try {
      const updated = await capaApi.updateIssue(issue.id, {
        status: nextStatus,
        resolutionNotes:
          isIssue && nextStatus === 'Resolved'
            ? resolutionNotes.trim()
            : undefined,
        rejectionReason:
          !isIssue && nextStatus === 'Rejected'
            ? rejectionReason.trim()
            : undefined,
        expectedVersion: issue.version,
      });
      setIssue(updated);
      reportSuccess(`Moved to ${nextStatus}`);
    } catch (err) {
      reportError(err, 'Failed to update status.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveNotes = async () => {
    setIsSaving(true);
    clearBannerError();
    try {
      const updated = await capaApi.updateIssue(issue.id, {
        resolutionNotes: resolutionNotes.trim() || null,
        expectedVersion: issue.version,
      });
      setIssue(updated);
      reportSuccess('Notes saved');
    } catch (err) {
      reportError(err, 'Failed to save notes.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLinkCapa = async () => {
    if (!selectedCapaId) return;
    setIsSaving(true);
    clearBannerError();
    try {
      const res = await capaApi.linkCapa(issue.id, selectedCapaId);
      setIssue(res.issue);
      setSelectedCapaId('');
      if (res.recurred) {
        reportSuccess('Issue linked — closed CAPA marked as Recurred!');
      } else if (!res.sameServiceType) {
        reportSuccess('Issue linked (note: CAPA has a different service type)');
      } else {
        reportSuccess('Issue linked to CAPA');
      }
    } catch (err) {
      reportError(err, 'Failed to link CAPA.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUnlinkCapa = async () => {
    setIsSaving(true);
    clearBannerError();
    try {
      const updated = await capaApi.unlinkCapa(issue.id);
      setIssue(updated);
      reportSuccess('CAPA unlinked');
    } catch (err) {
      reportError(err, 'Failed to unlink CAPA.');
    } finally {
      setIsSaving(false);
    }
  };

  const transitionLabel = (st: SupportIssueStatus): string => {
    if (!isIssue) {
      if (st === 'Approved') return 'Approve';
      if (st === 'Rejected') return 'Reject';
      if (st === 'InProgress') return 'Start';
      if (st === 'Completed') return 'Complete';
      if (st === 'UnderReview') return 'Move to Review';
    }
    return `Move to ${st}`;
  };

  return (
    <ErrorBoundary>
      <div className="space-y-5">
        <PageHeader
          title={`${issue.issueNumber} — ${issue.title}`}
          subtitle={`${issue.companyName ?? 'Client'} · ${issue.serviceType} · ${
            isIssue
              ? categoryLabel(issue.category)
              : changeTypeLabel(issue.changeType)
          }${issue.dealName ? ` · Deal: ${issue.dealName}` : ''}`}
          secondarySlot={
            <div className="flex items-center gap-2">
              <Link
                href={
                  isIssue ? '/capa?tab=issues' : '/capa?tab=changeRequests'
                }
              >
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
                onClick={loadIssue}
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

        {/* Status Stepper */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="rounded bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                {isIssue ? 'Issue' : 'Change Request'}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusBadgeClasses(
                  issue.status
                )}`}
              >
                {issue.status}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${severityBadgeClasses(
                  isIssue ? issue.severity : issue.priority
                )}`}
              >
                {isIssue ? issue.severity : issue.priority}
              </span>
              {!isIssue && issue.billable && (
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                  Billable
                </span>
              )}
            </div>

            {canEdit && nextStatuses.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {nextStatuses.map((next) => (
                  <Button
                    key={next}
                    size="sm"
                    variant={next === 'Rejected' ? 'danger' : 'primary'}
                    loading={isSaving}
                    onClick={() => handleTransition(next)}
                  >
                    {transitionLabel(next)}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div
          className={`grid grid-cols-1 gap-5 ${isIssue ? 'lg:grid-cols-3' : ''}`}
        >
          {/* Left: Details & Notes */}
          <div className={`space-y-4 ${isIssue ? 'lg:col-span-2' : ''}`}>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {isIssue
                  ? 'What happened, error and impact'
                  : 'What should change and why'}
              </h3>
              <p className="whitespace-pre-wrap text-sm text-[var(--text-secondary)]">
                {issue.description}
              </p>

              <div className="grid grid-cols-2 gap-3 border-t border-[var(--border)] pt-3 text-xs sm:grid-cols-4">
                <div>
                  <p className="text-[var(--text-muted)]">Channel</p>
                  <p className="font-medium text-[var(--text-primary)]">
                    {issue.channel}
                  </p>
                </div>
                {isIssue ? (
                  <>
                    <div>
                      <p className="text-[var(--text-muted)]">Category</p>
                      <p className="font-medium text-[var(--text-primary)]">
                        {categoryLabel(issue.category)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[var(--text-muted)]">Affected URL</p>
                      <p className="truncate font-medium text-[var(--text-primary)]">
                        {issue.affectedUrl || '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[var(--text-muted)]">Occurred At</p>
                      <p className="font-medium text-[var(--text-primary)]">
                        {issue.occurredAt
                          ? formatDateTime(issue.occurredAt, workspace.timeZone)
                          : '—'}
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <p className="text-[var(--text-muted)]">Change Type</p>
                      <p className="font-medium text-[var(--text-primary)]">
                        {changeTypeLabel(issue.changeType)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[var(--text-muted)]">Needed By</p>
                      <p className="font-medium text-[var(--text-primary)]">
                        {issue.neededByDate
                          ? formatDateTime(
                              issue.neededByDate,
                              workspace.timeZone
                            ).split(',')[0]
                          : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[var(--text-muted)]">Estimated Hours</p>
                      <p className="font-medium text-[var(--text-primary)]">
                        {issue.estimatedHours ?? '—'}
                      </p>
                    </div>
                  </>
                )}
              </div>
            </div>

            {isIssue ? (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Resolution Notes
                  </h3>
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={isSaving}
                      onClick={handleSaveNotes}
                    >
                      Save Notes
                    </Button>
                  )}
                </div>
                <textarea
                  id="issue-resolution-notes"
                  name="resolutionNotes"
                  rows={4}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  disabled={!canEdit}
                  placeholder="Required before marking the issue as Resolved..."
                  className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                />
              </div>
            ) : (
              (issue.status === 'UnderReview' || issue.rejectionReason) && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Rejection Reason
                  </h3>
                  <textarea
                    id="cr-rejection-reason"
                    name="rejectionReason"
                    rows={3}
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    disabled={!canEdit || issue.status === 'Rejected'}
                    placeholder="Required when rejecting a change request..."
                    className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                  />
                </div>
              )
            )}
          </div>

          {/* Right: Linked CAPA (Issue ONLY — never shown on CR) */}
          {isIssue && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Linked CAPA
                </h3>

                {issue.capaId && issue.capaNumber ? (
                  <div className="space-y-3">
                    <Link
                      href={`/capa/capas/${issue.capaId}`}
                      className="block rounded-[var(--radius-sm)] border border-[var(--accent)]/30 bg-[var(--accent)]/5 px-3 py-2 text-sm font-medium text-[var(--accent)] hover:underline"
                    >
                      {issue.capaNumber}
                    </Link>
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<Unlink className="h-3.5 w-3.5" />}
                        loading={isSaving}
                        onClick={handleUnlinkCapa}
                      >
                        Unlink CAPA
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-[var(--text-muted)]">
                      Not linked to any CAPA yet.
                    </p>
                    {canEdit && (
                      <div className="space-y-2">
                        <Select
                          id="link-capa-select"
                          name="capaId"
                          aria-label="Select CAPA to link"
                          value={selectedCapaId}
                          onChange={(e) => setSelectedCapaId(e.target.value)}
                        >
                          <option value="">Choose same-category CAPA...</option>
                          {availableCapas.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.capaNumber} — {c.title} ({c.serviceType},{' '}
                              {c.status})
                            </option>
                          ))}
                        </Select>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={!selectedCapaId}
                          loading={isSaving}
                          icon={<Link2 className="h-3.5 w-3.5" />}
                          onClick={handleLinkCapa}
                        >
                          Link CAPA
                        </Button>
                      </div>
                    )}
                    {canCreate && (
                      <Button
                        size="sm"
                        variant="primary"
                        icon={<Plus className="h-3.5 w-3.5" />}
                        onClick={() => setCapaModalOpen(true)}
                      >
                        Create New CAPA
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {isIssue && (
          <CapaFormModal
            open={capaModalOpen}
            preselectedIssues={[issue]}
            onClose={() => setCapaModalOpen(false)}
            onCreated={(capa) => {
              reportSuccess(`CAPA ${capa.capaNumber} created`);
              router.push(`/capa/capas/${capa.id}`);
            }}
          />
        )}
      </div>
    </ErrorBoundary>
  );
}
