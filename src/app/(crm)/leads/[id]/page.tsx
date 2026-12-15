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
import { StatusBadge } from '@/components/shared/StatusBadge';
import { PermissionGate } from '@/components/shared/PermissionGate';
import { ActivityTimeline } from '@/components/shared/ActivityTimeline';
import { InteractionModal } from '@/components/shared/InteractionModal';
import { LeadFormModal } from '@/components/leads/LeadFormModal';
import {
  AtomicConversionPayload,
  ConvertLeadModal,
} from '@/components/leads/ConvertLeadModal';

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
    id: `hist_lead_det_${leadDetailHistSeq++}`,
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
  const auditLogs = useAppSelector((s) => s.crm.auditLogs);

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
      <div className="mx-auto mt-12 max-w-lg rounded-xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">
          {!lead ? 'Lead Not Found' : 'Access Restricted'}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          {!lead
            ? `Lead "${leadId}" could not be found in ${workspace.companyName}.`
            : 'You do not have permission or record visibility scope to view this lead.'}
        </p>
        <Link
          href="/leads"
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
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
  };

  const handleAddInteraction = (interaction: CustomerInteraction) => {
    dispatch(logInteraction(interaction));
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
    <div className="space-y-6">
      {/* Breadcrumb & Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/leads"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Leads
          </Link>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900">
              {lead.fullName}
            </h1>
            <StatusBadge status={lead.leadStatus} />
            {lead.convertedAt && (
              <StatusBadge status="Converted" tone="emerald" />
            )}
            {lead.isArchived && <StatusBadge status="Archived" />}
          </div>
          <p className="mt-0.5 text-sm text-slate-500">
            {lead.companyName ?? 'Individual Prospect'} · Source:{' '}
            {lead.leadSource} · Owner: {getEmployeeName(lead.assignedEmployeeId)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PermissionGate module="Leads" action="Edit">
            <button
              type="button"
              onClick={() => setEditModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Lead
            </button>
          </PermissionGate>

          {canConvertLead && (
            <button
              type="button"
              onClick={() => setConvertModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              Convert Lead
            </button>
          )}
        </div>
      </div>

      {/* Converted Banner */}
      {lead.convertedAt && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Lead Atomically Converted
              </p>
              <p className="mt-0.5 text-xs text-emerald-700">
                Converted on {formatDateTime(lead.convertedAt, workspace.timeZone)}{' '}
                · Audit entries recorded ({auditLogs.length} total workspace
                audit events)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {convertedCompany && (
                <Link
                  href={`/customers/${convertedCompany.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  {convertedCompany.companyName}
                </Link>
              )}
              {convertedContact && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700">
                  <User className="h-3.5 w-3.5 text-emerald-600" />
                  {convertedContact.fullName}
                </span>
              )}
              {convertedDeal && (
                <Link
                  href={`/deals/${convertedDeal.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                >
                  <Briefcase className="h-3.5 w-3.5" />
                  {convertedDeal.dealName} (
                  {formatCurrency(
                    convertedDeal.dealValue,
                    workspace.currencyCode
                  )}
                  )
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Status Pipeline Stepper */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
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
                className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                    : disabled
                    ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700'
                }`}
              >
                {step}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 360 Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Overview & Linked Tasks */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">
              Lead Details
            </h2>
            <dl className="mt-4 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-slate-500">
                  <Mail className="h-3.5 w-3.5" />
                  Email
                </dt>
                <dd className="font-medium text-slate-900">
                  {lead.emailAddress}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-slate-500">
                  <Phone className="h-3.5 w-3.5" />
                  Phone
                </dt>
                <dd className="font-medium text-slate-900">
                  {lead.phoneNumber ?? '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-slate-500">
                  <Building2 className="h-3.5 w-3.5" />
                  Company
                </dt>
                <dd className="font-medium text-slate-900">
                  {lead.companyName ?? '—'}
                </dd>
              </div>
              <div className="border-t border-slate-100 pt-3">
                <dt className="text-slate-500">Service Interested</dt>
                <dd className="mt-1 font-semibold text-slate-900">
                  {lead.serviceInterested}
                </dd>
              </div>
              {lead.additionalNotes && (
                <div className="border-t border-slate-100 pt-3">
                  <dt className="text-slate-500">Additional Notes</dt>
                  <dd className="mt-1 rounded-lg bg-slate-50 p-3 text-slate-700">
                    {lead.additionalNotes}
                  </dd>
                </div>
              )}
              <div className="border-t border-slate-100 pt-3 text-[11px] text-slate-400">
                Created {formatDateTime(lead.createdAt, workspace.timeZone)} by{' '}
                {getEmployeeName(lead.createdBy)}
              </div>
            </dl>
          </div>

          {/* Linked Tasks */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Linked Tasks ({linkedTasks.length})
              </h2>
              <Link
                href="/tasks"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                All Tasks
              </Link>
            </div>

            {linkedTasks.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                No tasks linked to this lead.
              </p>
            ) : (
              <div className="space-y-3">
                {linkedTasks.map((task) => {
                  const done = task.status === 'Completed';
                  const overdue = isTaskOverdue(task.dueAt, task.status, now);

                  return (
                    <div
                      key={task.id}
                      className="flex items-start gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-3"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleTaskStatus(task.id)}
                        className="mt-0.5 text-slate-400 hover:text-indigo-600"
                      >
                        {done ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Circle className="h-4 w-4" />
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs font-semibold ${
                            done
                              ? 'text-slate-400 line-through'
                              : 'text-slate-900'
                          }`}
                        >
                          {task.taskTitle}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatDateTime(task.dueAt, workspace.timeZone)}
                          </span>
                          {overdue && (
                            <StatusBadge status="Overdue" tone="rose" />
                          )}
                          <StatusBadge status={task.priority} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: ActivityTimeline (Interactions & Append-Only History) */}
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
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}>
      <LeadDetailContent />
    </Suspense>
  );
}
