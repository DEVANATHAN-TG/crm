'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Archive,
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  Globe,
  History,
  MapPin,
  MessageSquarePlus,
  Plus,
  RotateCcw,
  ShieldAlert,
  Star,
  Users,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  canAccessRecord,
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import {
  addContact,
  appendHistory,
  logInteraction,
  setPrimaryContact,
  toggleArchiveCompany,
  toggleTaskComplete,
  updateCompany,
  updateContact,
} from '@/store/slices/crmSlice';
import {
  Company,
  Contact,
  CustomerInteraction,
  HistoryRecord,
} from '@/types/crm';
import {
  formatCurrency,
  formatDateTime,
  isTaskOverdue,
} from '@/lib/formatters';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { PermissionGate } from '@/components/shared/PermissionGate';
import { ActivityTimeline } from '@/components/shared/ActivityTimeline';
import { InteractionModal } from '@/components/shared/InteractionModal';
import { ArchiveConfirmModal } from '@/components/shared/ArchiveConfirmModal';
import { CompanyFormModal } from '@/components/customers/CompanyFormModal';
import { ContactFormModal } from '@/components/customers/ContactFormModal';

let companyDetailHistSeq = 1;
function createCompanyDetailHistory(
  entityId: string,
  actionType: string,
  performedBy: string,
  previousValue?: string,
  newValue?: string
): HistoryRecord {
  const id = `hist_comp_det_${companyDetailHistSeq++}`;
  return {
    id,
    entityType: 'Company',
    entityId,
    actionType,
    previousValue,
    newValue,
    performedBy,
    createdAt: new Date().toISOString(),
  };
}

function Company360Content() {
  const params = useParams<{ id: string }>();
  const companyId = params?.id ?? '';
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
  const companies = useAppSelector((s) => s.crm.companies);
  const contacts = useAppSelector((s) => s.crm.contacts);
  const deals = useAppSelector((s) => s.crm.deals);
  const pipelines = useAppSelector((s) => s.crm.pipelines);
  const tasks = useAppSelector((s) => s.crm.tasks);
  const histories = useAppSelector((s) => s.crm.histories);
  const interactions = useAppSelector((s) => s.crm.interactions);

  const canViewCustomers = hasAction(permissions, 'Customers', 'View');
  const canEditCustomers = hasAction(permissions, 'Customers', 'Edit');
  const canAssignCustomers = hasAction(permissions, 'Customers', 'Assign');

  const [activeTab, setActiveTab] = useState<
    'contacts' | 'deals' | 'tasks' | 'activity'
  >('contacts');

  const [editCompanyOpen, setEditCompanyOpen] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [interactionModalOpen, setInteractionModalOpen] = useState(false);
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);

  const company = useMemo(
    () => companies.find((c) => c.id === companyId),
    [companies, companyId]
  );

  const isAuthorized =
    canViewCustomers &&
    Boolean(company) &&
    canAccessRecord({
      permissions,
      currentUserId: currentUser.id,
      module: 'Customers',
      ownerId: company?.createdBy,
      assignedToId: company?.assignedEmployeeId,
      reportingHierarchy,
      employees,
    });

  const companyContacts = useMemo(
    () => contacts.filter((ct) => !ct.isArchived && ct.companyId === companyId),
    [contacts, companyId]
  );

  const companyDeals = useMemo(
    () => deals.filter((d) => !d.isArchived && d.companyId === companyId),
    [deals, companyId]
  );

  const companyDealIds = useMemo(
    () => new Set(companyDeals.map((d) => d.id)),
    [companyDeals]
  );

  const companyContactIds = useMemo(
    () => new Set(companyContacts.map((c) => c.id)),
    [companyContacts]
  );

  const linkedTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          !t.isArchived &&
          ((t.relatedEntityType === 'Company' &&
            t.relatedEntityId === companyId) ||
            (t.relatedEntityType === 'Deal' &&
              t.relatedEntityId &&
              companyDealIds.has(t.relatedEntityId)) ||
            (t.relatedEntityType === 'Contact' &&
              t.relatedEntityId &&
              companyContactIds.has(t.relatedEntityId)))
      ),
    [tasks, companyId, companyDealIds, companyContactIds]
  );

  const companyHistories = useMemo(
    () =>
      histories
        .filter((h) => h.entityType === 'Company' && h.entityId === companyId)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        ),
    [histories, companyId]
  );

  const companyInteractions = useMemo(
    () =>
      interactions
        .filter((i) => i.entityType === 'Company' && i.entityId === companyId)
        .sort(
          (a, b) =>
            new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
        ),
    [interactions, companyId]
  );

  const getEmployeeName = (employeeId?: string) =>
    employees.find((e) => e.id === employeeId)?.fullName ?? 'Unassigned';

  const getStageLabel = (pipelineId: string, stageId: string) => {
    const pipeline = pipelines.find((p) => p.id === pipelineId);
    const stage = pipeline?.stages.find((s) => s.id === stageId);
    return stage
      ? `${pipeline?.pipelineName ?? ''} · ${stage.stageName}`
      : stageId;
  };

  if (!canViewCustomers || !company || !isAuthorized) {
    return (
      <div className="mx-auto mt-12 max-w-lg rounded-xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">
          {!company ? 'Company Not Found' : 'Access Restricted'}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          {!company
            ? `Company "${companyId}" could not be found in ${workspace.companyName}.`
            : 'You do not have permission or record visibility scope to view this company.'}
        </p>
        <Link
          href="/customers"
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Customers
        </Link>
      </div>
    );
  }

  const handleSaveCompany = (updated: Company) => {
    dispatch(updateCompany(updated));
    dispatch(
      appendHistory(
        createCompanyDetailHistory(
          updated.id,
          'Company Updated',
          currentUser.id,
          `${company.companyName} (${company.industry ?? '—'})`,
          `${updated.companyName} (${updated.industry ?? '—'})`
        )
      )
    );
  };

  const handleReassignOwner = (newOwnerId: string) => {
    const prevOwner = getEmployeeName(company.assignedEmployeeId);
    const nextOwner = getEmployeeName(newOwnerId || undefined);
    dispatch(
      updateCompany({
        ...company,
        assignedEmployeeId: newOwnerId || undefined,
        updatedAt: new Date().toISOString(),
      })
    );
    dispatch(
      appendHistory(
        createCompanyDetailHistory(
          company.id,
          'Owner Reassigned',
          currentUser.id,
          prevOwner,
          nextOwner
        )
      )
    );
  };

  const handleToggleArchive = () => {
    const nextArchived = !company.isArchived;
    dispatch(toggleArchiveCompany(company.id));
    dispatch(
      appendHistory(
        createCompanyDetailHistory(
          company.id,
          nextArchived ? 'Company Soft-Archived' : 'Company Restored',
          currentUser.id,
          `isArchived: ${company.isArchived}`,
          `isArchived: ${nextArchived}`
        )
      )
    );
  };

  const handleSaveContact = (saved: Contact) => {
    const exists = contacts.some((c) => c.id === saved.id);
    if (exists) {
      dispatch(updateContact(saved));
    } else {
      dispatch(addContact(saved));
    }

    dispatch(
      appendHistory(
        createCompanyDetailHistory(
          company.id,
          exists ? 'Contact Updated' : 'Contact Added',
          currentUser.id,
          undefined,
          `${saved.fullName} (${saved.email})`
        )
      )
    );
  };

  const handleTogglePrimaryContact = (contactId: string) => {
    if (!canEditCustomers) return;
    const target = contacts.find((c) => c.id === contactId);
    dispatch(setPrimaryContact({ companyId: company.id, contactId }));
    if (target) {
      dispatch(
        appendHistory(
          createCompanyDetailHistory(
            company.id,
            'Primary Contact Changed',
            currentUser.id,
            undefined,
            target.fullName
          )
        )
      );
    }
  };

  const handleToggleTaskStatus = (taskId: string) => {
    dispatch(toggleTaskComplete({ taskId }));
  };

  const handleAddInteraction = (interaction: CustomerInteraction) => {
    dispatch(logInteraction(interaction));
  };

  const openDealsValue = companyDeals
    .filter((d) => d.closureStatus === 'Open')
    .reduce((sum, d) => sum + d.dealValue, 0);

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Profile Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <Link
          href="/customers"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Customers
        </Link>

        <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold text-slate-900">
                {company.companyName}
              </h1>
              <StatusBadge
                status={company.isArchived ? 'Archived' : 'Active'}
              />
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <span>{company.industry ?? 'Enterprise IT'}</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {company.location ?? 'India'}
              </span>
              {company.website && (
                <a
                  href={company.website}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                >
                  <Globe className="h-3.5 w-3.5" />
                  {company.website}
                </a>
              )}
              <span>
                Open Pipeline:{' '}
                <strong className="text-slate-900">
                  {formatCurrency(openDealsValue, workspace.currencyCode)}
                </strong>
              </span>
            </div>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            {canAssignCustomers && !company.isArchived && (
              <select
                aria-label="Reassign Account Owner"
                value={company.assignedEmployeeId ?? ''}
                onChange={(e) => handleReassignOwner(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500"
              >
                <option value="">Unassigned Owner</option>
                {employees.filter((e) => !e.isArchived).map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    Owner: {emp.fullName}
                  </option>
                ))}
              </select>
            )}

            <PermissionGate module="Customers" action="Edit">
              <button
                type="button"
                onClick={() => setInteractionModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                Log Interaction
              </button>

              <button
                type="button"
                onClick={() => setEditCompanyOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit
              </button>
            </PermissionGate>

            <PermissionGate module="Customers" action="Delete">
              <button
                type="button"
                onClick={() => setArchiveModalOpen(true)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold ${
                  company.isArchived
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                }`}
              >
                {company.isArchived ? (
                  <>
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore
                  </>
                ) : (
                  <>
                    <Archive className="h-3.5 w-3.5" />
                    Archive
                  </>
                )}
              </button>
            </PermissionGate>
          </div>
        </div>
      </div>

      {/* 360° Relational Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab('contacts')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'contacts'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          Contacts ({companyContacts.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('deals')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'deals'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <Briefcase className="h-3.5 w-3.5" />
          Deals ({companyDeals.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('tasks')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'tasks'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          Tasks ({linkedTasks.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('activity')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'activity'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <History className="h-3.5 w-3.5" />
          Activity & History ({companyInteractions.length + companyHistories.length})
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'contacts' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Company Contacts
              </h2>
              <p className="text-xs text-slate-500">
                Stakeholders and decision makers linked to {company.companyName}
              </p>
            </div>
            <PermissionGate module="Customers" action="Create">
              <button
                type="button"
                onClick={() => {
                  setEditingContact(null);
                  setContactModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Contact
              </button>
            </PermissionGate>
          </div>

          {companyContacts.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              No active contacts recorded for this company.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {companyContacts.map((ct) => (
                <div
                  key={ct.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        {ct.fullName}
                      </p>
                      {ct.isPrimary && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                          <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-500" />
                          Primary
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {ct.designation ?? 'Stakeholder'}
                    </p>
                    <p className="mt-2 text-xs text-slate-700">{ct.email}</p>
                    <p className="text-xs text-slate-500">{ct.phone}</p>
                  </div>

                  <div className="flex flex-col items-end gap-1.5">
                    <PermissionGate module="Customers" action="Edit">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingContact(ct);
                          setContactModalOpen(true);
                        }}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Edit
                      </button>
                      {!ct.isPrimary && (
                        <button
                          type="button"
                          onClick={() => handleTogglePrimaryContact(ct.id)}
                          className="text-[11px] font-medium text-indigo-600 hover:underline"
                        >
                          Make Primary
                        </button>
                      )}
                    </PermissionGate>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'deals' && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {companyDeals.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              No deals associated with {company.companyName}.
            </p>
          ) : (
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Deal Name</th>
                  <th className="px-4 py-3">Pipeline & Stage</th>
                  <th className="px-4 py-3">Value</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Expected Close</th>
                  <th className="px-4 py-3">Owner</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {companyDeals.map((deal) => (
                  <tr key={deal.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <Link
                        href={`/deals/${deal.id}`}
                        className="font-semibold text-indigo-700 hover:underline"
                      >
                        {deal.dealName}
                      </Link>
                      <p className="text-[11px] text-slate-500">
                        {deal.serviceProduct}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {getStageLabel(deal.pipelineId, deal.dealStageId)}
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-slate-900">
                      {formatCurrency(deal.dealValue, workspace.currencyCode)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={deal.closureStatus} />
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {deal.expectedClosingDate}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {getEmployeeName(deal.assignedEmployeeId)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab === 'tasks' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          {linkedTasks.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              No active tasks linked to {company.companyName}.
            </p>
          ) : (
            <div className="space-y-3">
              {linkedTasks.map((task) => {
                const done = task.status === 'Completed';
                const overdue = isTaskOverdue(task.dueAt, task.status, now);

                return (
                  <div
                    key={task.id}
                    className="flex items-start gap-3 rounded-lg border border-slate-100 bg-slate-50/70 p-3.5"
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
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p
                          className={`text-xs font-semibold ${
                            done
                              ? 'text-slate-400 line-through'
                              : 'text-slate-900'
                          }`}
                        >
                          {task.taskTitle}
                        </p>
                        <div className="flex items-center gap-1.5">
                          {overdue && (
                            <StatusBadge status="Overdue" tone="rose" />
                          )}
                          <StatusBadge status={task.priority} />
                          <StatusBadge status={task.status} />
                        </div>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Due {formatDateTime(task.dueAt, workspace.timeZone)} ·{' '}
                        Assignee: {getEmployeeName(task.assignedEmployeeId)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'activity' && (
        <ActivityTimeline
          histories={companyHistories}
          interactions={companyInteractions}
          onLogInteraction={() => setInteractionModalOpen(true)}
          canLogInteraction={canEditCustomers && !company.isArchived}
        />
      )}

      {/* Edit Company Modal */}
      {editCompanyOpen && (
        <CompanyFormModal
          isOpen={editCompanyOpen}
          onClose={() => setEditCompanyOpen(false)}
          initialCompany={company}
          assignableEmployees={employees.filter((e) => !e.isArchived)}
          onSave={handleSaveCompany}
        />
      )}

      {/* Add / Edit Contact Modal */}
      {contactModalOpen && (
        <ContactFormModal
          isOpen={contactModalOpen}
          onClose={() => {
            setContactModalOpen(false);
            setEditingContact(null);
          }}
          initialContact={editingContact}
          companies={companies}
          fixedCompanyId={company.id}
          assignableEmployees={employees.filter((e) => !e.isArchived)}
          onSave={handleSaveContact}
        />
      )}

      {/* Log Interaction Modal */}
      <InteractionModal
        isOpen={interactionModalOpen}
        onClose={() => setInteractionModalOpen(false)}
        entityType="Company"
        entityId={company.id}
        entityLabel={company.companyName}
        onSubmit={handleAddInteraction}
      />

      {/* Soft Archive / Restore Modal */}
      <ArchiveConfirmModal
        isOpen={archiveModalOpen}
        onClose={() => setArchiveModalOpen(false)}
        onConfirm={handleToggleArchive}
        entityType="Company"
        entityName={company.companyName}
        isCurrentlyArchived={company.isArchived}
      />
    </div>
  );
}

export default function Company360DetailPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}>
      <Company360Content />
    </Suspense>
  );
}
