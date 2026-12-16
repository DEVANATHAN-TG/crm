'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRightLeft,
  Briefcase,
  Building2,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  Mail,
  Phone,
  ShieldAlert,
  User,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  canAccessRecord,
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import {
  appendAuditLog,
  appendHistory,
  convertLeadAtomic,
  logInteraction,
  toggleTaskComplete,
  updateLead,
} from '@/store/slices/crmSlice';
import { CustomerInteraction, Lead, LeadStatus } from '@/types/crm';
import {
  formatCurrency,
  formatDateTime,
  isTaskOverdue,
} from '@/lib/formatters';
import { PageHeader } from '@/components/layout/PageHeader';
import { PermissionGate } from '@/components/shared/PermissionGate';
import { ActivityTimeline } from '@/components/shared/ActivityTimeline';
import { InteractionModal } from '@/components/shared/InteractionModal';
import { LeadFormModal } from '@/components/leads/LeadFormModal';
import {
  AtomicConversionPayload,
  ConvertLeadModal,
} from '@/components/leads/ConvertLeadModal';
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

let leadDetailHistSeq = 1;
function createLeadDetailHistory(
  entityId: string,
  actionType: string,
  performedBy: string,
  previousValue?: string,
  newValue?: string,
  createdAt = new Date().toISOString()
) {
  return {
    id: `hist_lead_det_${Date.now()}_${leadDetailHistSeq++}`,
    entityType: 'Lead' as const,
    entityId,
    actionType,
    previousValue,
    newValue,
    performedBy,
    createdAt,
  };
}

function LeadDetailContent() {
  const params = useParams<{ id: string }>();
  const leadId = params?.id ?? '';
  const [now, setNow] = useState<number | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const dispatch = useAppDispatch();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const employees = useAppSelector((s) => s.employees.employees);
  const reportingHierarchy = useAppSelector(
    (s) => s.employees.reportingHierarchy
  );
  const leads = useAppSelector((s) => s.crm.leads);
  const companies = useAppSelector((s) => s.crm.companies);
  const contacts = useAppSelector((s) => s.crm.contacts);
  const deals = useAppSelector((s) => s.crm.deals);
  const tasks = useAppSelector((s) => s.crm.tasks);
  const pipelines = useAppSelector((s) => s.crm.pipelines);
  const histories = useAppSelector((s) => s.crm.histories);
  const interactions = useAppSelector((s) => s.crm.interactions);

  const canViewLeads = hasAction(permissions, 'Leads', 'View');
  const canEditLeads = hasAction(permissions, 'Leads', 'Edit');
  const canCreateCustomer = hasAction(permissions, 'Customers', 'Create');

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [convertModalOpen, setConvertModalOpen] = useState(false);
  const [interactionModalOpen, setInteractionModalOpen] = useState(false);

  const lead = useMemo(
    () => leads.find((l) => l.id === leadId),
    [leads, leadId]
  );

  const isAuthorized =
    canViewLeads &&
    Boolean(lead) &&
    canAccessRecord({
      permissions,
      currentUserId: currentUser.id,
      module: 'Leads',
      ownerId: lead?.createdBy,
      assignedToId: lead?.assignedEmployeeId,
      reportingHierarchy,
      employees,
    });

  const leadHistories = useMemo(
    () =>
      histories
        .filter((h) => h.entityType === 'Lead' && h.entityId === leadId)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        ),
    [histories, leadId]
  );

  const leadInteractions = useMemo(
    () =>
      interactions
        .filter((i) => i.entityType === 'Lead' && i.entityId === leadId)
        .sort(
          (a, b) =>
            new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
        ),
    [interactions, leadId]
  );

  const linkedTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          !t.isArchived &&
          t.relatedEntityType === 'Lead' &&
          t.relatedEntityId === leadId
      ),
    [tasks, leadId]
  );

  const convertedCompany = useMemo(
    () => companies.find((c) => c.id === lead?.convertedCompanyId),
    [companies, lead?.convertedCompanyId]
  );

  const convertedContact = useMemo(
    () => contacts.find((c) => c.id === lead?.convertedContactId),
    [contacts, lead?.convertedContactId]
  );

  const convertedDeal = useMemo(
    () => deals.find((d) => d.id === lead?.convertedDealId),
    [deals, lead?.convertedDealId]
  );

  const getEmployeeName = (employeeId?: string) =>
    employees.find((e) => e.id === employeeId)?.fullName ?? 'Unassigned';

  if (!canViewLeads || !lead || !isAuthorized) {
    return (
      <div className="mx-auto mt-12 max-w-lg rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
        <ShieldAlert className="mx-auto mb-3 h-7 w-7 text-[var(--status-lost)]" />
        <h1 className="text-[16px] font-semibold text-[var(--text-primary)]">
          {!lead ? 'Lead Not Found' : 'Access Restricted'}
        </h1>
        <p className="mt-1.5 text-[13px] text-[var(--text-secondary)]">
          {!lead
            ? `Lead "${leadId}" could not be found in ${workspace.companyName}.`
            : 'You do not have permission or record visibility scope to view this lead.'}
        </p>
        <Link
          href="/leads"
          className="mt-5 inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--accent)] px-4 py-2 text-[13px] font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] active:bg-[var(--accent-pressed)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Leads
        </Link>
      </div>
    );
  }

  const handleStatusChange = (nextStatus: LeadStatus) => {
    if (!canEditLeads || lead.isArchived || lead.leadStatus === nextStatus) {
      return;
    }
    const prevStatus = lead.leadStatus;
    const nowIso = new Date().toISOString();

    dispatch(updateLead({ ...lead, leadStatus: nextStatus, updatedAt: nowIso }));
    dispatch(
      appendHistory(
        createLeadDetailHistory(
          lead.id,
          'Status Changed',
          currentUser.id,
          prevStatus,
          nextStatus,
          nowIso
        )
      )
    );
    toast({
      title: `Status updated to ${nextStatus}`,
      variant: 'success',
    });
  };

  const handleSaveEdit = (updated: Lead) => {
    dispatch(updateLead(updated));
    dispatch(
      appendHistory(
        createLeadDetailHistory(
          updated.id,
          'Lead Details Updated',
          currentUser.id,
          `Status: ${lead.leadStatus} | Service: ${lead.serviceInterested}`,
          `Status: ${updated.leadStatus} | Service: ${updated.serviceInterested}`
        )
      )
    );
    toast({
      title: 'Lead updated',
      variant: 'success',
    });
  };

  const handleAtomicConvert = (payload: AtomicConversionPayload) => {
    dispatch(
      convertLeadAtomic({
        leadId: lead.id,
        convertedAt: payload.convertedAt,
        newCompany: payload.isNewCompany ? payload.company : undefined,
        existingCompanyId: payload.isNewCompany ? undefined : payload.company.id,
        newContact: payload.contact,
        newDeal: payload.deal,
      })
    );
    dispatch(appendHistory(payload.historyRecord));
    dispatch(appendAuditLog(payload.auditLog));
    toast({
      title: 'Lead converted',
      description: payload.deal
        ? `Created deal "${payload.deal.dealName}"`
        : `Created contact "${payload.contact.fullName}"`,
      variant: 'success',
    });
  };

  const handleAddInteraction = (interaction: CustomerInteraction) => {
    dispatch(logInteraction(interaction));
    toast({
      title: 'Interaction logged',
      variant: 'success',
    });
  };

  const handleToggleTaskStatus = (taskId: string) => {
    dispatch(toggleTaskComplete({ taskId }));
  };

  const canConvertLead =
    !lead.isArchived &&
    !lead.convertedAt &&
    canEditLeads &&
    canCreateCustomer;

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/leads"
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Leads
        </Link>

        <PageHeader
          title={lead.fullName}
          subtitle={`${lead.companyName ?? 'Individual Prospect'} · Source: ${
            lead.leadSource
          } · Owner: ${getEmployeeName(lead.assignedEmployeeId)}`}
          secondarySlot={
            <div className="flex items-center gap-2">
              <StatusDot status={lead.leadStatus} />
              {lead.convertedAt && <StatusDot status="Converted" tone="won" />}
              {lead.isArchived && <StatusDot status="Archived" tone="muted" />}
              <PermissionGate module="Leads" action="Edit">
                <Button
                  variant="secondary"
                  size="md"
                  icon={<Edit3 className="h-4 w-4" />}
                  onClick={() => setEditModalOpen(true)}
                >
                  Edit
                </Button>
              </PermissionGate>
            </div>
          }
          primaryAction={
            canConvertLead ? (
              <Button
                variant="primary"
                size="md"
                icon={<ArrowRightLeft className="h-4 w-4" />}
                onClick={() => setConvertModalOpen(true)}
              >
                Convert Lead
              </Button>
            ) : undefined
          }
        />
      </div>

      {/* Converted Banner */}
      {lead.convertedAt && (
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--accent-tint)] p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                Lead Converted
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Converted on {formatDateTime(lead.convertedAt, workspace.timeZone)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {convertedCompany && (
                <Link
                  href={`/customers/${convertedCompany.id}`}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
                >
                  <Building2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                  {convertedCompany.companyName}
                </Link>
              )}
              {convertedContact && (
                <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)]">
                  <User className="h-3.5 w-3.5" />
                  {convertedContact.fullName}
                </span>
              )}
              {convertedDeal && (
                <Link
                  href={`/deals/${convertedDeal.id}`}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  <Briefcase className="h-3.5 w-3.5" />
                  {convertedDeal.dealName} (
                  <span className="tabular-nums">
                    {formatCurrency(
                      convertedDeal.dealValue,
                      workspace.currencyCode
                    )}
                  </span>
                  )
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Status Pipeline Stepper */}
      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <p className="mb-3 text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Lead Qualification Pipeline
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {PIPELINE_STEPS.map((step) => {
            const isActive = lead.leadStatus === step;
            const disabled = !canEditLeads || lead.isArchived;

            return (
              <button
                key={step}
                type="button"
                disabled={disabled}
                onClick={() => handleStatusChange(step)}
                className={`rounded-[var(--radius-sm)] border px-3 py-2 text-xs font-medium transition-colors duration-[var(--duration-fast)] ${
                  isActive
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]'
                    : disabled
                    ? 'cursor-not-allowed border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)]'
                    : 'cursor-pointer border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
                }`}
              >
                {step}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 360 Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Overview & Linked Tasks */}
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Lead Details
            </h2>
            <dl className="mt-4 space-y-3 text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <Mail className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  Email
                </dt>
                <dd className="font-medium text-[var(--text-primary)]">
                  {lead.emailAddress}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <Phone className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  Phone
                </dt>
                <dd className="font-medium text-[var(--text-primary)]">
                  {lead.phoneNumber ?? '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <Building2 className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  Company
                </dt>
                <dd className="font-medium text-[var(--text-primary)]">
                  {lead.companyName ?? '—'}
                </dd>
              </div>
              <div className="border-t border-[var(--border)] pt-3">
                <dt className="text-xs text-[var(--text-secondary)]">
                  Service Interested
                </dt>
                <dd className="mt-1 font-medium text-[var(--text-primary)]">
                  {lead.serviceInterested}
                </dd>
              </div>
              {lead.additionalNotes && (
                <div className="border-t border-[var(--border)] pt-3">
                  <dt className="text-xs text-[var(--text-secondary)]">
                    Additional Notes
                  </dt>
                  <dd className="mt-1 rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--text-primary)]">
                    {lead.additionalNotes}
                  </dd>
                </div>
              )}
              <div className="border-t border-[var(--border)] pt-3 text-[11px] text-[var(--text-muted)]">
                Created {formatDateTime(lead.createdAt, workspace.timeZone)} by{' '}
                {getEmployeeName(lead.createdBy)}
              </div>
            </dl>
          </div>

          {/* Linked Tasks */}
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Linked Tasks ({linkedTasks.length})
              </h2>
              <Link
                href="/tasks"
                className="text-xs font-medium text-[var(--accent)] hover:underline"
              >
                All Tasks
              </Link>
            </div>

            {linkedTasks.length === 0 ? (
              <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                No tasks linked to this lead.
              </p>
            ) : (
              <div className="space-y-2.5">
                {linkedTasks.map((task) => {
                  const done = task.status === 'Completed';
                  const overdue = isTaskOverdue(task.dueAt, task.status, now);

                  return (
                    <div
                      key={task.id}
                      className="flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleTaskStatus(task.id)}
                        className="mt-0.5 text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        {done ? (
                          <CheckCircle2 className="h-4 w-4 text-[var(--status-won)]" />
                        ) : (
                          <Circle className="h-4 w-4" />
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs font-medium ${
                            done
                              ? 'text-[var(--text-muted)] line-through'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {task.taskTitle}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatDateTime(task.dueAt, workspace.timeZone)}
                          </span>
                          {overdue && <StatusDot status="Overdue" tone="lost" />}
                          <StatusDot status={task.priority} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: ActivityTimeline */}
        <div className="lg:col-span-7">
          <ActivityTimeline
            histories={leadHistories}
            interactions={leadInteractions}
            onLogInteraction={() => setInteractionModalOpen(true)}
            canLogInteraction={canEditLeads && !lead.isArchived}
          />
        </div>
      </div>

      {/* Edit Lead Modal */}
      {editModalOpen && (
        <LeadFormModal
          isOpen={editModalOpen}
          onClose={() => setEditModalOpen(false)}
          initialLead={lead}
          assignableEmployees={employees.filter((e) => !e.isArchived)}
          onSave={handleSaveEdit}
        />
      )}

      {/* Atomic Convert Modal */}
      {convertModalOpen && (
        <ConvertLeadModal
          isOpen={convertModalOpen}
          onClose={() => setConvertModalOpen(false)}
          lead={lead}
          existingCompanies={companies}
          pipelines={pipelines}
          onConvert={handleAtomicConvert}
        />
      )}

      {/* Log Interaction Modal */}
      <InteractionModal
        isOpen={interactionModalOpen}
        onClose={() => setInteractionModalOpen(false)}
        entityType="Lead"
        entityId={lead.id}
        entityLabel={lead.fullName}
        onSubmit={handleAddInteraction}
      />
    </div>
  );
}

export default function LeadDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-[13px] text-[var(--text-secondary)]">
          Loading...
        </div>
      }
    >
      <LeadDetailContent />
    </Suspense>
  );
}
