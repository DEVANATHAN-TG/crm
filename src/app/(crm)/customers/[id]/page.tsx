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
import { Button, Select, StatusDot, useToast } from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { PermissionGate } from '@/components/shared/PermissionGate';
import { ActivityTimeline } from '@/components/shared/ActivityTimeline';
import { InteractionModal } from '@/components/shared/InteractionModal';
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
  const { toast } = useToast();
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
      <div className="mx-auto mt-12 max-w-lg">
        <EmptyState
          icon={ShieldAlert}
          title={!company ? 'Company Not Found' : 'Access Restricted'}
          description={
            !company
              ? `Company "${companyId}" could not be found in ${workspace.companyName}.`
              : 'You do not have permission or record visibility scope to view this company.'
          }
          action={
            <Link
              href="/customers"
              className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Customers
            </Link>
          }
        />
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
    toast({ title: 'Company updated', variant: 'success' });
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
    toast({ title: 'Owner updated', description: `Assigned to ${nextOwner}` });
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
    toast({
      title: nextArchived ? 'Company archived' : 'Company restored',
      description: company.companyName,
      actionLabel: 'Undo',
      onAction: () => dispatch(toggleArchiveCompany(company.id)),
    });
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
    toast({
      title: exists ? 'Contact updated' : 'Contact added',
      description: saved.fullName,
      variant: 'success',
    });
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
      toast({ title: `${target.fullName} set as primary contact` });
    }
  };

  const handleToggleTaskStatus = (taskId: string) => {
    dispatch(toggleTaskComplete({ taskId }));
  };

  const handleAddInteraction = (interaction: CustomerInteraction) => {
    dispatch(logInteraction(interaction));
    toast({ title: 'Interaction logged', variant: 'success' });
  };

  const openDealsValue = companyDeals
    .filter((d) => d.closureStatus === 'Open')
    .reduce((sum, d) => sum + d.dealValue, 0);

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/customers"
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Customers
        </Link>

        <PageHeader
          title={company.companyName}
          subtitle={`${company.industry ?? 'Company'} · ${
            company.location ?? 'No location'
          }`}
          secondarySlot={
            <div className="flex flex-wrap items-center gap-2">
              <StatusDot status={company.isArchived ? 'Archived' : 'Active'} />
              <PermissionGate module="Customers" action="Log">
                {!company.isArchived && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<MessageSquarePlus className="h-3.5 w-3.5" />}
                    onClick={() => setInteractionModalOpen(true)}
                  >
                    Log Interaction
                  </Button>
                )}
              </PermissionGate>
              <PermissionGate module="Customers" action="Edit">
                {!company.isArchived && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Edit3 className="h-3.5 w-3.5" />}
                    onClick={() => setEditCompanyOpen(true)}
                  >
                    Edit
                  </Button>
                )}
              </PermissionGate>
              <PermissionGate module="Customers" action="Delete">
                <Button
                  variant={company.isArchived ? 'secondary' : 'danger'}
                  size="sm"
                  icon={
                    company.isArchived ? (
                      <RotateCcw className="h-3.5 w-3.5" />
                    ) : (
                      <Archive className="h-3.5 w-3.5" />
                    )
                  }
                  onClick={handleToggleArchive}
                >
                  {company.isArchived ? 'Restore' : 'Archive'}
                </Button>
              </PermissionGate>
            </div>
          }
        />
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-4">
        <div>
          <p className="text-xs text-[var(--text-muted)]">Open Pipeline</p>
          <p className="mt-1 text-[16px] font-semibold text-[var(--text-primary)] tabular-nums">
            {formatCurrency(openDealsValue, workspace.currencyCode)}
          </p>
        </div>
        <div>
          <p className="text-xs text-[var(--text-muted)]">Contacts</p>
          <p className="mt-1 text-[16px] font-semibold text-[var(--text-primary)] tabular-nums">
            {companyContacts.length}
          </p>
        </div>
        <div>
          <p className="text-xs text-[var(--text-muted)]">Website</p>
          {company.website ? (
            <a
              href={company.website}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-[13px] font-medium text-[var(--accent)] hover:underline truncate"
            >
              <Globe className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{company.website}</span>
            </a>
          ) : (
            <p className="mt-1 text-[13px] text-[var(--text-muted)]">—</p>
          )}
        </div>
        <div>
          <p className="text-xs text-[var(--text-muted)]">Account Owner</p>
          {canAssignCustomers && !company.isArchived ? (
            <div className="mt-1">
              <Select
                value={company.assignedEmployeeId ?? ''}
                onChange={(e) => handleReassignOwner(e.target.value)}
              >
                <option value="">Unassigned</option>
                {employees
                  .filter((e) => !e.isArchived)
                  .map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName}
                    </option>
                  ))}
              </Select>
            </div>
          ) : (
            <p className="mt-1 text-[13px] font-medium text-[var(--text-primary)]">
              {getEmployeeName(company.assignedEmployeeId)}
            </p>
          )}
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-[var(--border)]">
        {[
          { key: 'contacts', label: `Contacts (${companyContacts.length})`, icon: Users },
          { key: 'deals', label: `Deals (${companyDeals.length})`, icon: Briefcase },
          { key: 'tasks', label: `Tasks (${linkedTasks.length})`, icon: Clock },
          {
            key: 'activity',
            label: `Activity (${companyInteractions.length + companyHistories.length})`,
            icon: History,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key as typeof activeTab)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-[13px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--accent)] text-[var(--accent)]'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'contacts' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Stakeholders &amp; Contacts
            </h2>
            <PermissionGate module="Customers" action="Create">
              {!company.isArchived && (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setEditingContact(null);
                    setContactModalOpen(true);
                  }}
                >
                  Add Contact
                </Button>
              )}
            </PermissionGate>
          </div>

          {companyContacts.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No contacts linked yet"
              description="Add a stakeholder contact to track conversations and primary points of contact."
            />
          ) : (
            <div className="divide-y divide-[var(--border)] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
              {companyContacts.map((ct) => (
                <div
                  key={ct.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[var(--text-primary)]">
                        {ct.fullName}
                      </span>
                      {ct.isPrimary && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)]">
                          <Star className="h-3 w-3 fill-current" />
                          Primary
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {ct.designation ? `${ct.designation} · ` : ''}
                      {ct.email} · {ct.phone}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {canEditCustomers && !ct.isPrimary && !company.isArchived && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleTogglePrimaryContact(ct.id)}
                      >
                        Set Primary
                      </Button>
                    )}
                    {canEditCustomers && !company.isArchived && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditingContact(ct);
                          setContactModalOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'deals' && (
        <div className="space-y-3">
          {companyDeals.length === 0 ? (
            <EmptyState
              icon={Briefcase}
              title="No deals for this company"
              description="Opportunities linked to this company will appear here."
            />
          ) : (
            <div className="divide-y divide-[var(--border)] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
              {companyDeals.map((deal) => (
                <Link
                  key={deal.id}
                  href={`/deals/${deal.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  <div>
                    <p className="font-medium text-[var(--text-primary)]">
                      {deal.dealName}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {getStageLabel(deal.pipelineId, deal.dealStageId)}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <StatusDot status={deal.closureStatus} />
                    <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                      {formatCurrency(deal.dealValue, workspace.currencyCode)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'tasks' && (
        <div className="space-y-3">
          {linkedTasks.length === 0 ? (
            <EmptyState
              icon={Clock}
              title="No tasks linked"
              description="Follow-ups and tasks related to this company will appear here."
            />
          ) : (
            <div className="divide-y divide-[var(--border)] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
              {linkedTasks.map((task) => {
                const isDone = task.status === 'Completed';
                const overdue = isTaskOverdue(task.dueAt, task.status, now);
                return (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => handleToggleTaskStatus(task.id)}
                        aria-label="Toggle task complete"
                        className="text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        {isDone ? (
                          <CheckCircle2 className="h-4 w-4 text-[var(--status-won)]" />
                        ) : (
                          <Circle className="h-4 w-4" />
                        )}
                      </button>
                      <div className="min-w-0">
                        <p
                          className={`truncate font-medium ${
                            isDone
                              ? 'line-through text-[var(--text-muted)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {task.taskTitle}
                        </p>
                        <p
                          className={`text-xs tabular-nums ${
                            overdue
                              ? 'text-[var(--status-lost)]'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          Due {formatDateTime(task.dueAt, workspace.timeZone)} ·{' '}
                          {getEmployeeName(task.assignedEmployeeId)}
                        </p>
                      </div>
                    </div>
                    <StatusDot status={overdue ? 'Overdue' : task.status} />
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
          canLogInteraction={!company.isArchived}
          onLogInteraction={() => setInteractionModalOpen(true)}
        />
      )}

      {editCompanyOpen && (
        <CompanyFormModal
          isOpen={editCompanyOpen}
          onClose={() => setEditCompanyOpen(false)}
          initialCompany={company}
          assignableEmployees={employees.filter((e) => !e.isArchived)}
          onSave={handleSaveCompany}
        />
      )}

      {contactModalOpen && (
        <ContactFormModal
          isOpen={contactModalOpen}
          onClose={() => setContactModalOpen(false)}
          initialContact={editingContact}
          companies={companies}
          fixedCompanyId={company.id}
          assignableEmployees={employees.filter((e) => !e.isArchived)}
          onSave={handleSaveContact}
        />
      )}

      {interactionModalOpen && (
        <InteractionModal
          isOpen={interactionModalOpen}
          onClose={() => setInteractionModalOpen(false)}
          entityType="Company"
          entityId={company.id}
          entityLabel={company.companyName}
          onSubmit={handleAddInteraction}
        />
      )}
    </div>
  );
}

export default function Company360Page() {
  return (
    <Suspense
      fallback={
        <div className="p-4 text-sm text-[var(--text-muted)]">
          Loading company...
        </div>
      }
    >
      <Company360Content />
    </Suspense>
  );
}
