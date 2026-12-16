'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRightLeft,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  ExternalLink,
  Mail,
  MessageSquarePlus,
  Phone,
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
import {
  CustomerInteraction,
  Employee,
  Lead,
  LeadStatus,
} from '@/types/crm';
import {
  formatCurrency,
  formatDateTime,
  isTaskOverdue,
} from '@/lib/formatters';
import {
  Button,
  Drawer,
  Input,
  PopoverMenu,
  PopoverMenuItem,
  Select,
  StatusDot,
  Textarea,
  getInitials,
  useToast,
} from '@/components/ui';
import { ActivityTimeline } from '@/components/shared/ActivityTimeline';
import { InteractionModal } from '@/components/shared/InteractionModal';
import {
  AtomicConversionPayload,
  ConvertLeadModal,
} from '@/components/leads/ConvertLeadModal';

const LEAD_STATUSES: LeadStatus[] = [
  'New',
  'Contacted',
  'Qualified',
  'Proposal Sent',
  'Negotiation',
  'Won',
  'Lost',
];

let drawerHistSeq = 1;
function createDrawerHistory(
  entityId: string,
  actionType: string,
  performedBy: string,
  previousValue?: string,
  newValue?: string,
  createdAt = new Date().toISOString()
) {
  return {
    id: `hist_lead_drawer_${Date.now()}_${drawerHistSeq++}`,
    entityType: 'Lead' as const,
    entityId,
    actionType,
    previousValue,
    newValue,
    performedBy,
    createdAt,
  };
}

interface LeadDetailDrawerProps {
  lead: Lead | null;
  open: boolean;
  onClose: () => void;
  assignableEmployees: Employee[];
  now: number | null;
}

export function LeadDetailDrawer({
  lead,
  open,
  onClose,
  assignableEmployees,
  now,
}: LeadDetailDrawerProps) {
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
  const tasks = useAppSelector((s) => s.crm.tasks);
  const pipelines = useAppSelector((s) => s.crm.pipelines);
  const histories = useAppSelector((s) => s.crm.histories);
  const interactions = useAppSelector((s) => s.crm.interactions);

  const canViewLeads = hasAction(permissions, 'Leads', 'View');
  const canEditLeads = hasAction(permissions, 'Leads', 'Edit');
  const canAssignLeads = hasAction(permissions, 'Leads', 'Assign');
  const canCreateCustomer = hasAction(permissions, 'Customers', 'Create');

  const [isEditingFields, setIsEditingFields] = useState(false);
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editCompany, setEditCompany] = useState('');
  const [editService, setEditService] = useState('');
  const [editSource, setEditSource] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const [convertModalOpen, setConvertModalOpen] = useState(false);
  const [interactionModalOpen, setInteractionModalOpen] = useState(false);

  const leadId = lead?.id ?? '';

  const isAuthorized = Boolean(
    lead &&
      canViewLeads &&
      canAccessRecord({
        permissions,
        currentUserId: currentUser.id,
        module: 'Leads',
        ownerId: lead.createdBy,
        assignedToId: lead.assignedEmployeeId,
        reportingHierarchy,
        employees,
      })
  );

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

  const startInlineEdit = () => {
    if (!lead) return;
    setEditEmail(lead.emailAddress);
    setEditPhone(lead.phoneNumber ?? '');
    setEditCompany(lead.companyName ?? '');
    setEditService(lead.serviceInterested);
    setEditSource(lead.leadSource);
    setEditNotes(lead.additionalNotes ?? '');
    setIsEditingFields(true);
  };

  const handleSaveInlineFields = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead || !editEmail.trim() || !editService.trim()) return;

    const prevLead = lead;
    const nowIso = new Date().toISOString();
    const updated: Lead = {
      ...lead,
      emailAddress: editEmail.trim(),
      phoneNumber: editPhone.trim() || undefined,
      companyName: editCompany.trim() || undefined,
      serviceInterested: editService.trim(),
      leadSource: editSource,
      additionalNotes: editNotes.trim() || undefined,
      updatedAt: nowIso,
    };

    try {
      dispatch(updateLead(updated));
      dispatch(
        appendHistory(
          createDrawerHistory(
            lead.id,
            'Lead Details Updated',
            currentUser.id,
            `Service: ${prevLead.serviceInterested} | Source: ${prevLead.leadSource}`,
            `Service: ${updated.serviceInterested} | Source: ${updated.leadSource}`,
            nowIso
          )
        )
      );
      setIsEditingFields(false);
      toast({
        title: 'Lead details saved',
        variant: 'success',
      });
    } catch {
      dispatch(updateLead(prevLead));
      toast({
        title: 'Could not save lead details',
        description: 'Changes have been rolled back.',
        variant: 'error',
      });
    }
  };

  const handleStatusChange = (nextStatus: LeadStatus) => {
    if (!lead || !canEditLeads || lead.isArchived || lead.leadStatus === nextStatus) {
      return;
    }
    const prevLead = lead;
    const nowIso = new Date().toISOString();
    try {
      dispatch(updateLead({ ...lead, leadStatus: nextStatus, updatedAt: nowIso }));
      dispatch(
        appendHistory(
          createDrawerHistory(
            lead.id,
            'Status Changed',
            currentUser.id,
            prevLead.leadStatus,
            nextStatus,
            nowIso
          )
        )
      );
      toast({
        title: `Status updated to ${nextStatus}`,
        variant: 'success',
      });
    } catch {
      dispatch(updateLead(prevLead));
      toast({
        title: 'Failed to update status',
        variant: 'error',
      });
    }
  };

  const handleOwnerChange = (nextOwnerId: string) => {
    if (!lead || !canAssignLeads || lead.isArchived) return;
    const normalizedNext = nextOwnerId === '__unassigned__' ? undefined : nextOwnerId;
    if (lead.assignedEmployeeId === normalizedNext) return;

    const prevLead = lead;
    const prevOwner = getEmployeeName(lead.assignedEmployeeId);
    const nextOwner = getEmployeeName(normalizedNext);
    const nowIso = new Date().toISOString();

    try {
      dispatch(
        updateLead({
          ...lead,
          assignedEmployeeId: normalizedNext,
          updatedAt: nowIso,
        })
      );
      dispatch(
        appendHistory(
          createDrawerHistory(
            lead.id,
            'Owner Reassigned',
            currentUser.id,
            prevOwner,
            nextOwner,
            nowIso
          )
        )
      );
      toast({
        title: `Assigned to ${nextOwner}`,
        variant: 'success',
      });
    } catch {
      dispatch(updateLead(prevLead));
      toast({
        title: 'Failed to reassign owner',
        variant: 'error',
      });
    }
  };

  const handleAtomicConvert = (payload: AtomicConversionPayload) => {
    if (!lead) return;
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

  const statusMenuItems: PopoverMenuItem[] = LEAD_STATUSES.map((st) => ({
    id: st,
    label: st,
    statusDot: st,
  }));

  const ownerMenuItems: PopoverMenuItem[] = [
    { id: '__unassigned__', label: 'Unassigned', avatarInitials: '—' },
    ...assignableEmployees.map((emp) => ({
      id: emp.id,
      label: emp.fullName,
      description: emp.designation,
      avatarInitials: getInitials(emp.fullName),
    })),
  ];

  const canConvertLead = Boolean(
    lead && !lead.isArchived && !lead.convertedAt && canEditLeads && canCreateCustomer
  );

  return (
    <>
      <Drawer
        open={open && Boolean(lead)}
        onClose={() => {
          setIsEditingFields(false);
          onClose();
        }}
        title={lead?.fullName ?? 'Lead Details'}
        subtitle={
          lead
            ? `${lead.companyName ?? 'Individual'} · ${lead.leadSource}`
            : undefined
        }
        headerActions={
          lead ? (
            <Link
              href={`/leads/${lead.id}`}
              className="inline-flex h-8 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
              title="Open full page"
            >
              <span>Full view</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          ) : null
        }
      >
        {!lead || !isAuthorized ? (
          <div className="py-10 text-center text-[13px] text-[var(--text-secondary)]">
            {!lead
              ? 'Lead not found.'
              : 'You do not have permission to view this lead.'}
          </div>
        ) : (
          <div className="space-y-5">
            {/* Quick Status, Owner & Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
              <div className="flex flex-wrap items-center gap-3">
                {canEditLeads && !lead.isArchived ? (
                  <PopoverMenu
                    searchable
                    searchPlaceholder="Set status..."
                    selectedId={lead.leadStatus}
                    items={statusMenuItems}
                    onSelect={(item) => handleStatusChange(item.id as LeadStatus)}
                    trigger={
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] cursor-pointer"
                      >
                        <StatusDot status={lead.leadStatus} />
                      </button>
                    }
                  />
                ) : (
                  <StatusDot status={lead.leadStatus} />
                )}

                {canAssignLeads && !lead.isArchived ? (
                  <PopoverMenu
                    searchable
                    searchPlaceholder="Assign owner..."
                    selectedId={lead.assignedEmployeeId ?? '__unassigned__'}
                    items={ownerMenuItems}
                    onSelect={(item) => handleOwnerChange(item.id)}
                    trigger={
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] cursor-pointer"
                      >
                        <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent-tint)] text-[9px] font-semibold text-[var(--accent)]">
                          {lead.assignedEmployeeId
                            ? getInitials(getEmployeeName(lead.assignedEmployeeId))
                            : '—'}
                        </span>
                        <span>{getEmployeeName(lead.assignedEmployeeId)}</span>
                      </button>
                    }
                  />
                ) : (
                  <span className="text-xs text-[var(--text-secondary)]">
                    {getEmployeeName(lead.assignedEmployeeId)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {canEditLeads && !lead.isArchived && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<MessageSquarePlus className="h-3.5 w-3.5" />}
                    onClick={() => setInteractionModalOpen(true)}
                  >
                    Log Interaction
                  </Button>
                )}
                {canConvertLead && (
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<ArrowRightLeft className="h-3.5 w-3.5" />}
                    onClick={() => setConvertModalOpen(true)}
                  >
                    Convert to Deal
                  </Button>
                )}
              </div>
            </div>

            {/* Converted Banner */}
            {lead.convertedAt && (
              <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--accent-tint)] p-3.5">
                <p className="text-xs font-semibold text-[var(--accent)]">
                  Converted on {formatDateTime(lead.convertedAt, workspace.timeZone)}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {convertedCompany && (
                    <Link
                      href={`/customers/${convertedCompany.id}`}
                      className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
                    >
                      <Building2 className="h-3 w-3 text-[var(--accent)]" />
                      {convertedCompany.companyName}
                    </Link>
                  )}
                  {convertedContact && (
                    <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text-secondary)]">
                      <User className="h-3 w-3" />
                      {convertedContact.fullName}
                    </span>
                  )}
                  {convertedDeal && (
                    <Link
                      href={`/deals/${convertedDeal.id}`}
                      className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] hover:underline"
                    >
                      <Briefcase className="h-3 w-3" />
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
            )}

            {/* Inline Editable Details Card */}
            <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
                  Lead Details
                </h3>
                {canEditLeads && !lead.isArchived && !isEditingFields && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Edit3 className="h-3.5 w-3.5" />}
                    onClick={startInlineEdit}
                  >
                    Edit
                  </Button>
                )}
              </div>

              {isEditingFields ? (
                <form onSubmit={handleSaveInlineFields} className="space-y-3">
                  <Input
                    label="Email *"
                    type="email"
                    required
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                  />
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Input
                      label="Phone"
                      type="text"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                    />
                    <Input
                      label="Company"
                      type="text"
                      value={editCompany}
                      onChange={(e) => setEditCompany(e.target.value)}
                    />
                  </div>
                  <Input
                    label="Service Interested *"
                    type="text"
                    required
                    value={editService}
                    onChange={(e) => setEditService(e.target.value)}
                  />
                  <Select
                    label="Source"
                    value={editSource}
                    onChange={(e) => setEditSource(e.target.value)}
                    options={workspace.leadSources.map((src) => ({
                      value: src,
                      label: src,
                    }))}
                  />
                  <Textarea
                    label="Notes"
                    rows={3}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                  />
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setIsEditingFields(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      icon={<Check className="h-3.5 w-3.5" />}
                    >
                      Save
                    </Button>
                  </div>
                </form>
              ) : (
                <dl className="space-y-2.5 text-[13px]">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                      <Mail className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      Email
                    </dt>
                    <dd className="truncate font-medium text-[var(--text-primary)]">
                      {lead.emailAddress}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                      <Phone className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      Phone
                    </dt>
                    <dd className="font-medium text-[var(--text-primary)]">
                      {lead.phoneNumber ?? '—'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                      <Building2 className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      Company
                    </dt>
                    <dd className="font-medium text-[var(--text-primary)]">
                      {lead.companyName ?? '—'}
                    </dd>
                  </div>
                  <div className="border-t border-[var(--border)] pt-2.5">
                    <dt className="text-xs text-[var(--text-secondary)]">
                      Service Interested
                    </dt>
                    <dd className="mt-0.5 font-medium text-[var(--text-primary)]">
                      {lead.serviceInterested}
                    </dd>
                  </div>
                  {lead.additionalNotes && (
                    <div className="border-t border-[var(--border)] pt-2.5">
                      <dt className="text-xs text-[var(--text-secondary)]">
                        Notes
                      </dt>
                      <dd className="mt-1 rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] p-2.5 text-xs text-[var(--text-primary)]">
                        {lead.additionalNotes}
                      </dd>
                    </div>
                  )}
                  <div className="border-t border-[var(--border)] pt-2 text-[11px] text-[var(--text-muted)]">
                    Created {formatDateTime(lead.createdAt, workspace.timeZone)} by{' '}
                    {getEmployeeName(lead.createdBy)}
                  </div>
                </dl>
              )}
            </section>

            {/* Linked Tasks */}
            <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
                  Linked Tasks ({linkedTasks.length})
                </h3>
                <Link
                  href="/tasks"
                  className="text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  View all
                </Link>
              </div>
              {linkedTasks.length === 0 ? (
                <p className="py-2 text-xs text-[var(--text-muted)]">
                  No tasks linked to this lead.
                </p>
              ) : (
                <div className="space-y-2">
                  {linkedTasks.map((task) => {
                    const done = task.status === 'Completed';
                    const overdue = isTaskOverdue(task.dueAt, task.status, now);
                    return (
                      <div
                        key={task.id}
                        className="flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            dispatch(toggleTaskComplete({ taskId: task.id }))
                          }
                          aria-label={
                            done ? 'Mark task incomplete' : 'Mark task complete'
                          }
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
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Activity Timeline */}
            <ActivityTimeline
              histories={leadHistories}
              interactions={leadInteractions}
              onLogInteraction={() => setInteractionModalOpen(true)}
              canLogInteraction={canEditLeads && !lead.isArchived}
            />
          </div>
        )}
      </Drawer>

      {lead && convertModalOpen && (
        <ConvertLeadModal
          isOpen={convertModalOpen}
          onClose={() => setConvertModalOpen(false)}
          lead={lead}
          existingCompanies={companies}
          pipelines={pipelines}
          onConvert={handleAtomicConvert}
        />
      )}

      {lead && interactionModalOpen && (
        <InteractionModal
          isOpen={interactionModalOpen}
          onClose={() => setInteractionModalOpen(false)}
          entityType="Lead"
          entityId={lead.id}
          entityLabel={lead.fullName}
          onSubmit={handleAddInteraction}
        />
      )}
    </>
  );
}
