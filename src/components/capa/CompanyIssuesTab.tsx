'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, ShieldAlert } from 'lucide-react';
import {
  capaApi,
  DeliveredServiceDto,
  SupportIssueDto,
} from '@/lib/api/capa';
import { ApiError } from '@/lib/api/client';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import { formatDateTime } from '@/lib/formatters';
import { Button } from '@/components/ui';
import { EmptyState } from '@/components/shared/EmptyState';
import { RequestFormModal } from './RequestFormModal';
import {
  categoryLabel,
  severityBadgeClasses,
  statusBadgeClasses,
} from './capaHelpers';

export interface CompanyIssuesTabProps {
  companyId: string;
  companyName?: string;
  timeZone: string;
}

export function CompanyIssuesTab({
  companyId,
  companyName,
  timeZone,
}: CompanyIssuesTabProps) {
  const permissions = useAppSelector(selectCurrentPermissions);
  const canCreate = hasAction(permissions, 'Capa', 'Create');

  const [items, setItems] = useState<SupportIssueDto[]>([]);
  const [deliveredServices, setDeliveredServices] = useState<
    DeliveredServiceDto[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    let active = true;

    capaApi
      .listIssuesByCompany(companyId, { page: 1, limit: 50 })
      .then((res) => {
        if (!active) return;
        setItems(res.data?.issues ?? []);
        setDeliveredServices(res.data?.deliveredServices ?? []);
        setForbidden(false);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 403) {
          setForbidden(true);
        } else {
          setError(
            err instanceof ApiError ? err.message : 'Failed to load issues.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [companyId, reloadTick]);

  if (loading) {
    return (
      <div className="space-y-2 py-4">
        <div className="h-10 animate-pulse rounded bg-[var(--surface-subtle)]" />
        <div className="h-10 animate-pulse rounded bg-[var(--surface-subtle)]" />
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-[var(--status-lost)]" />
        <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
          Access Restricted
        </p>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          You do not have permission to view support issues for this client.
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 p-4 text-xs text-[var(--status-lost)]">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Delivered Services (Won Deals) */}
      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Delivered Services ({deliveredServices.length})
          </h3>
          {canCreate && (
            <Button
              size="sm"
              variant="primary"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setModalOpen(true)}
            >
              New Issue
            </Button>
          )}
        </div>
        {deliveredServices.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            No Won deals recorded for this client yet.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {deliveredServices.map((svc) => (
              <Link
                key={svc.id}
                href={`/deals/${svc.id}`}
                className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
              >
                {svc.dealName}{' '}
                <span className="text-[var(--text-muted)]">
                  ({svc.serviceProduct})
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Issues List */}
      {items.length === 0 ? (
        <EmptyState
          title="No support issues"
          description="No client issues or update requests have been logged for this company yet."
        />
      ) : (
        <div className="divide-y divide-[var(--border)] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
          {items.map((issue) => (
            <div
              key={issue.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
            >
              <div className="min-w-0">
                <Link
                  href={`/capa/issues/${issue.id}`}
                  className="font-semibold text-[var(--accent)] hover:underline"
                >
                  {issue.issueNumber} — {issue.title}
                </Link>
                <p className="mt-0.5 text-[var(--text-muted)]">
                  {issue.serviceType} · {categoryLabel(issue.category)} ·{' '}
                  {formatDateTime(issue.reportedAt, timeZone)}
                  {issue.capaNumber ? ` · CAPA: ${issue.capaNumber}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${severityBadgeClasses(
                    issue.severity
                  )}`}
                >
                  {issue.severity}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusBadgeClasses(
                    issue.status
                  )}`}
                >
                  {issue.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <RequestFormModal
        open={modalOpen}
        defaultCompanyId={companyId}
        defaultCompanyName={companyName}
        onClose={() => setModalOpen(false)}
        onCreated={() => setReloadTick((t) => t + 1)}
      />
    </div>
  );
}
