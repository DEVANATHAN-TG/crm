'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Briefcase,
  Building2,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  Mail,
  MessageSquarePlus,
  Phone,
  RefreshCw,
  ShieldAlert,
  User,
} from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import {
  CustomerInteraction,
  HistoryRecord,
  Lead,
  LeadStatus,
  TaskItem,
} from '@/types/crm';
import {
  leadsApi,
  mapLeadDto,
  mapLeadHistoryDto,
} from '@/lib/api/leads';
import {
  interactionsApi,
  mapInteractionDto,
} from '@/lib/api/interactions';
import { apiClient, ApiError } from '@/lib/api/client';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { formatDate, formatDateTime, isTaskOverdue } from '@/lib/formatters';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActivityTimeline } from '@/components/shared/ActivityTimeline';
import { InteractionModal } from '@/components/shared/InteractionModal';
import { LeadFormModal } from '@/components/leads/LeadFormModal';
import { ConvertLeadModal } from '@/components/leads/ConvertLeadModal';
import { Button, StatusDot, useToast } from '@/components/ui';

const PIPELINE_STEPS: LeadStatus[] = [
  'New',
  'Contacted',
  'Qualified',
  'Proposal Sent',
  'Negotiation',
  'Won',
  'Lost',
];

function LeadDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const leadId = params?.id ?? '';
  const { toast } = useToast();

  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);
  const { employees: employeeOptions } = useEmployeeOptions();

  const canViewLeads = hasAction(permissions, 'Leads', 'View');
  const canEditLeads = hasAction(permissions, 'Leads', 'Edit');
  const canCreateCustomer = hasAction(permissions, 'Customers', 'Create');

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const [lead, setLead] = useState<Lead | null>(null);
  const [version, setVersion] = useState(0);
  const [histories, setHistories] = useState<HistoryRecord[]>([]);
  const [interactions, setInteractions] = useState<CustomerInteraction[]>([]);
  const [linkedTasks, setLinkedTasks] = useState<TaskItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [versionConflict, setVersionConflict] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [convertModalOpen, setConvertModalOpen] = useState(false);
  const [interactionModalOpen, setInteractionModalOpen] = useState(false);

  const reload = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setIsForbidden(false);
    setVersionConflict(false);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!leadId || !canViewLeads) return;

    let active = true;
    Promise.all([
      leadsApi.getLead(leadId),
      interactionsApi
        .listInteractions({ entityType: 'Lead', entityId: leadId, limit: 50 })
        .catch(() => ({ items: [], meta: { page: 1, limit: 50, total: 0, totalPages: 1 } })),
      apiClient
        .getWithMeta<
          Array<{
            _id?: string;
            id?: string;
            workspaceId: string;
            taskTitle: string;
            taskType: TaskItem['taskType'];
            description?: string;
            assignedEmployeeId: string;
            dueAt: string;
            priority: TaskItem['priority'];
            status: TaskItem['status'];
            isArchived: boolean;
            createdBy: string;
            createdAt: string;
          }>
        >(`/api/tasks?relatedEntityType=Lead&relatedEntityId=${leadId}&limit=20`)
        .catch(() => ({ data: [] })),
    ])
      .then(([leadRes, interRes, tasksRes]) => {
        if (!active) return;
        const mapped = mapLeadDto(leadRes.lead);
        setLead(mapped.lead);
        setVersion(mapped.version);
        setHistories(leadRes.histories.map(mapLeadHistoryDto));
        setInteractions(interRes.items.map(mapInteractionDto));
        setLinkedTasks(
          tasksRes.data.map((t) => ({
            id: t.id ?? t._id ?? '',
            workspaceId: String(t.workspaceId),
            taskTitle: t.taskTitle,
            taskType: t.taskType,
            description: t.description,
            relatedEntityType: 'Lead',
            relatedEntityId: leadId,
            assignedEmployeeId: String(t.assignedEmployeeId),
            dueAt: t.dueAt,
            priority: t.priority,
            status: t.status,
            isArchived: t.isArchived,
            createdBy: String(t.createdBy),
            createdAt: t.createdAt,
          }))
        );
        setError(null);
        setIsForbidden(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          if (err.status === 403) setIsForbidden(true);
          else if (err.status === 404) setLead(null);
          else setError(err.message);
        } else {
          setError('Failed to load lead details.');
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [leadId, canViewLeads, reloadTick]);

  const handleStatusChange = async (nextStatus: LeadStatus) => {
    if (!lead || !canEditLeads || lead.leadStatus === nextStatus) return;

    setVersionConflict(false);
    try {
      await leadsApi.updateLead(lead.id, {
        leadStatus: nextStatus,
        expectedVersion: version,
      });
      toast({ title: `Status updated to ${nextStatus}`, variant: 'success' });
      reload();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409 && err.code === 'VERSION_CONFLICT') {
          setVersionConflict(true);
          toast({
            title: 'Conflict',
            description:
              'This record was changed by someone else. Reload and try again.',
            variant: 'error',
          });
        } else {
          toast({
            title: 'Update failed',
            description: err.message,
            variant: 'error',
          });
        }
      }
    }
  };

  const handleCreateInteraction = async (interaction: CustomerInteraction) => {
    if (!lead) return;
    try {
      await interactionsApi.createInteraction({
        entityType: 'Lead',
        entityId: lead.id,
        channel: interaction.channel,
        direction: interaction.direction,
        summary: interaction.summary,
        occurredAt: interaction.occurredAt,
      });
      toast({ title: 'Interaction logged', variant: 'success' });
      reload();
    } catch (err) {
      toast({
        title: 'Failed to log interaction',
        description: err instanceof ApiError ? err.message : 'Try again.',
        variant: 'error',
      });
    }
  };

  if (!canViewLeads || isForbidden) {
    return (
      <div className="mx-auto max-w-2xl rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-[var(--status-lost)]" />
        <h1 className="mt-3 text-lg font-bold text-[var(--text-primary)]">
          Access Restricted
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          You do not have permission to view this lead.
        </p>
        <Link href="/leads" className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Leads
        </Link>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-12 w-64 animate-pulse rounded-[var(--radius-md)] bg-[var(--surface-subtle)]" />
        <div className="h-48 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]" />
      </div>
    );
  }

  if (error || !lead) {
    return (
      <div className="mx-auto max-w-2xl rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-[var(--status-lost)]" />
        <h1 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
          {error ?? 'Lead not found'}
        </h1>
        <div className="mt-4 flex justify-center gap-2">
          <Button variant="secondary" size="sm" onClick={reload} icon={<RefreshCw className="h-3.5 w-3.5" />}>
            Retry
          </Button>
          <Link href="/leads">
            <Button variant="secondary" size="sm">Back to Leads</Button>
          </Link>
        </div>
      </div>
    );
  }

  const assignedEmployee = lead.assignedEmployeeId
    ? employeeOptions.find((e) => e.id === lead.assignedEmployeeId)
    : undefined;
  const isConverted = Boolean(lead.convertedAt);
  const currentStepIdx = PIPELINE_STEPS.indexOf(lead.leadStatus);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
        <Link href="/leads" className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]">
          <ArrowLeft className="h-3.5 w-3.5" /> Leads
        </Link>
        <span>/</span>
        <span className="font-medium text-[var(--text-primary)]">{lead.fullName}</span>
      </div>

      <PageHeader
        title={lead.fullName}
        subtitle={`${lead.companyName ? `${lead.companyName} · ` : ''}${lead.serviceInterested}`}
        primaryAction={
          <div className="flex flex-wrap items-center gap-2">
            {canEditLeads && (
              <Button
                variant="secondary"
                size="sm"
                icon={<MessageSquarePlus className="h-3.5 w-3.5" />}
                onClick={() => setInteractionModalOpen(true)}
              >
                Log Activity
              </Button>
            )}
            {canEditLeads && (
              <Button
                variant="secondary"
                size="sm"
                icon={<Edit3 className="h-3.5 w-3.5" />}
                onClick={() => setEditModalOpen(true)}
              >
                Edit
              </Button>
            )}
            {canEditLeads && canCreateCustomer && !isConverted && !lead.isArchived && (
              <Button
                variant="primary"
                size="sm"
                icon={<ArrowRightLeft className="h-3.5 w-3.5" />}
                onClick={() => setConvertModalOpen(true)}
              >
                Convert Lead
              </Button>
            )}
          </div>
        }
      />

      {versionConflict && (
        <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-xs text-[var(--status-lost)]">
          <span>This record was changed by someone else. Reload and try again.</span>
          <Button variant="secondary" size="sm" onClick={reload} icon={<RefreshCw className="h-3 w-3" />}>
            Reload
          </Button>
        </div>
      )}

      {isConverted && (
        <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-md)] border border-[var(--status-won)]/30 bg-[var(--status-won)]/10 px-4 py-3 text-xs">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--status-won)]" />
          <span className="font-medium text-[var(--text-primary)]">
            Converted on {formatDateTime(lead.convertedAt!, workspace.timeZone)}
          </span>
          {lead.convertedCompanyId && (
            <Link
              href={`/customers/${lead.convertedCompanyId}`}
              className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
            >
              <Building2 className="h-3.5 w-3.5" /> View Company
            </Link>
          )}
          {lead.convertedDealId && (
            <Link
              href={`/deals/${lead.convertedDealId}`}
              className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
            >
              <Briefcase className="h-3.5 w-3.5" /> View Deal
            </Link>
          )}
        </div>
      )}

      {/* 7-Step Qualification Stepper */}
      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex flex-wrap items-center gap-2">
          {PIPELINE_STEPS.map((step, idx) => {
            const isActive = lead.leadStatus === step;
            const isPast = idx < currentStepIdx && lead.leadStatus !== 'Lost';
            return (
              <button
                key={step}
                type="button"
                disabled={!canEditLeads || isConverted}
                onClick={() => void handleStatusChange(step)}
                className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:cursor-not-allowed ${
                  isActive
                    ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent)]'
                    : isPast
                      ? 'border-[var(--status-won)]/30 bg-[var(--status-won)]/10 text-[var(--status-won)]'
                      : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isPast ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <Circle className="h-3.5 w-3.5" />
                )}
                {step}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <ActivityTimeline
            histories={histories}
            interactions={interactions}
            onLogInteraction={() => setInteractionModalOpen(true)}
            canLogInteraction={canEditLeads && !lead.isArchived}
          />
        </div>

        <div className="space-y-5">
          {/* Details card */}
          <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Lead Details
            </h2>
            <dl className="mt-3 space-y-2.5 text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--text-secondary)]">Status</dt>
                <dd><StatusDot status={lead.leadStatus} /></dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                  <Mail className="h-3.5 w-3.5" /> Email
                </dt>
                <dd className="truncate font-medium text-[var(--text-primary)]">{lead.emailAddress}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                  <Phone className="h-3.5 w-3.5" /> Phone
                </dt>
                <dd className="tabular-nums text-[var(--text-primary)]">{lead.phoneNumber || '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--text-secondary)]">Source</dt>
                <dd className="text-[var(--text-primary)]">{lead.leadSource}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                  <User className="h-3.5 w-3.5" /> Employee
                </dt>
                <dd className="text-right text-[var(--text-primary)]">
                  <div>{assignedEmployee?.fullName ?? 'Unassigned'}</div>
                  {lead.assignedEmployeeId && (
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {lead.assignedBy
                        ? `Assigned by ${lead.assignedBy.fullName}`
                        : lead.leadSource === 'Website'
                        ? 'Assigned by Web intake'
                        : 'Assigned'}
                      {lead.assignedAt
                        ? ` on ${formatDate(lead.assignedAt, workspace.timeZone)}`
                        : ''}
                    </div>
                  )}
                </dd>
              </div>
            </dl>
            {lead.additionalNotes && (
              <div className="mt-4 border-t border-[var(--border)] pt-3">
                <p className="text-xs font-medium text-[var(--text-muted)]">Notes</p>
                <p className="mt-1 whitespace-pre-wrap text-xs text-[var(--text-secondary)]">
                  {lead.additionalNotes}
                </p>
              </div>
            )}
          </section>

          {/* Linked Tasks */}
          <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Linked Tasks ({linkedTasks.length})
            </h2>
            <div className="mt-3 space-y-2">
              {linkedTasks.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No linked tasks yet.</p>
              ) : (
                linkedTasks.map((t) => {
                  const overdue = isTaskOverdue(t.dueAt, t.status, now);
                  return (
                    <div
                      key={t.id}
                      className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[var(--text-primary)]">{t.taskTitle}</span>
                        <StatusDot status={t.status} />
                      </div>
                      <div className={`mt-1 inline-flex items-center gap-1 ${overdue ? 'text-[var(--status-lost)]' : 'text-[var(--text-muted)]'}`}>
                        <Clock className="h-3 w-3" />
                        {formatDateTime(t.dueAt, workspace.timeZone)}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>

      {editModalOpen && (
        <LeadFormModal
          isOpen={editModalOpen}
          onClose={() => setEditModalOpen(false)}
          initialLead={lead}
          expectedVersion={version}
          onSaved={() => {
            toast({ title: 'Lead updated', variant: 'success' });
            reload();
          }}
        />
      )}

      {convertModalOpen && (
        <ConvertLeadModal
          isOpen={convertModalOpen}
          onClose={() => setConvertModalOpen(false)}
          lead={lead}
          onConverted={(res) => {
            toast({ title: 'Lead converted', variant: 'success' });
            const dealId = res.deal?.id ?? res.deal?._id;
            const companyId = res.company.id ?? res.company._id;
            if (dealId) router.push(`/deals/${dealId}`);
            else if (companyId) router.push(`/customers/${companyId}`);
            else reload();
          }}
        />
      )}

      {interactionModalOpen && (
        <InteractionModal
          isOpen={interactionModalOpen}
          onClose={() => setInteractionModalOpen(false)}
          entityType="Lead"
          entityId={lead.id}
          entityLabel={lead.fullName}
          onSubmit={(interaction) => void handleCreateInteraction(interaction)}
        />
      )}
    </div>
  );
}

export default function LeadDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-[var(--text-secondary)]">
          Loading lead...
        </div>
      }
    >
      <LeadDetailContent />
    </Suspense>
  );
}
