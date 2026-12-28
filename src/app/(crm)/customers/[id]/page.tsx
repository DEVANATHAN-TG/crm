'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Briefcase,
  Clock,
  Edit3,
  History,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Star,
  Users,
} from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import {
  Company,
  Contact,
  CustomerInteraction,
  HistoryRecord,
} from '@/types/crm';
import {
  companiesApi,
  Company360Tab,
  mapCompanyDto,
} from '@/lib/api/companies';
import {
  BackendContactDto,
  contactsApi,
  ContactWithVersion,
  mapContactDto,
} from '@/lib/api/contacts';
import {
  BackendInteractionDto,
  interactionsApi,
  mapInteractionDto,
} from '@/lib/api/interactions';
import { ApiError } from '@/lib/api/client';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import {
  formatCurrency,
  formatDateTime,
  isTaskOverdue,
} from '@/lib/formatters';
import { Button, Select, StatusDot, useToast } from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { ActivityTimeline } from '@/components/shared/ActivityTimeline';
import { InteractionModal } from '@/components/shared/InteractionModal';
import { ArchiveConfirmModal } from '@/components/shared/ArchiveConfirmModal';
import { CompanyFormModal } from '@/components/customers/CompanyFormModal';
import { ContactFormModal } from '@/components/customers/ContactFormModal';
import { CompanyIssuesTab } from '@/components/capa/CompanyIssuesTab';

interface TabDealItem {
  _id?: string;
  id?: string;
  dealName: string;
  dealValue: number;
  closureStatus: string;
  serviceProduct?: string;
}

interface TabTaskItem {
  _id?: string;
  id?: string;
  taskTitle: string;
  dueAt: string;
  status: string;
  priority: string;
}

interface ActivityEntry {
  kind: 'history' | 'interaction';
  timestamp: string;
  item: Record<string, unknown>;
}

function Company360Content() {
  const params = useParams<{ id: string }>();
  const companyId = params?.id ?? '';
  const { toast } = useToast();

  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);
  const { employees: employeeOptions } = useEmployeeOptions();

  const canViewCustomers = hasAction(permissions, 'Customers', 'View');
  const canEditCustomers = hasAction(permissions, 'Customers', 'Edit');
  const canAssignCustomers = hasAction(permissions, 'Customers', 'Assign');
  const canDeleteCustomers = hasAction(permissions, 'Customers', 'Delete');
  const canCreateCustomers = hasAction(permissions, 'Customers', 'Create');
  const canViewCapa = hasAction(permissions, 'Capa', 'View');

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const [company, setCompany] = useState<Company | null>(null);
  const [version, setVersion] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [versionConflict, setVersionConflict] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const [activeTab, setActiveTab] = useState<Company360Tab | 'issues'>('contacts');
  const [tabTick, setTabTick] = useState(0);
  const [tabLoading, setTabLoading] = useState(false);
  const [tabForbidden, setTabForbidden] = useState(false);
  const [tabError, setTabError] = useState<string | null>(null);

  const [contactsTab, setContactsTab] = useState<ContactWithVersion[]>([]);
  const [dealsTab, setDealsTab] = useState<TabDealItem[]>([]);
  const [tasksTab, setTasksTab] = useState<TabTaskItem[]>([]);
  const [historiesTab, setHistoriesTab] = useState<HistoryRecord[]>([]);
  const [interactionsTab, setInteractionsTab] = useState<CustomerInteraction[]>([]);

  const [editCompanyOpen, setEditCompanyOpen] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<ContactWithVersion | null>(null);
  const [interactionModalOpen, setInteractionModalOpen] = useState(false);
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const reloadCompany = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setIsForbidden(false);
    setVersionConflict(false);
    setReloadTick((t) => t + 1);
    setTabTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!companyId || !canViewCustomers) return;

    let active = true;
    companiesApi
      .getCompany(companyId)
      .then((res) => {
        if (!active) return;
        const mapped = mapCompanyDto(res.company);
        setCompany(mapped.company);
        setVersion(mapped.version);
        setError(null);
        setIsForbidden(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          if (err.status === 403) setIsForbidden(true);
          else if (err.status === 404) setCompany(null);
          else setError(err.message);
        } else {
          setError('Failed to load company.');
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [companyId, canViewCustomers, reloadTick]);

  useEffect(() => {
    if (!companyId || !company || activeTab === 'issues') return;

    let active = true;
    companiesApi
      .getCompany360(companyId, activeTab)
      .then((res) => {
        if (!active) return;
        setTabForbidden(false);
        setTabError(null);
        if (activeTab === 'contacts') {
          setContactsTab((res.items as BackendContactDto[]).map(mapContactDto));
        } else if (activeTab === 'deals') {
          setDealsTab(res.items as TabDealItem[]);
        } else if (activeTab === 'tasks') {
          setTasksTab(res.items as TabTaskItem[]);
        } else {
          const entries = res.items as ActivityEntry[];
          const hList: HistoryRecord[] = [];
          const iList: CustomerInteraction[] = [];
          for (const e of entries) {
            if (e.kind === 'history') {
              const h = e.item;
              hList.push({
                id: String(h.id ?? h._id ?? ''),
                entityType: 'Company',
                entityId: companyId,
                actionType: String(h.actionType ?? 'Updated'),
                previousValue:
                  h.previousValue != null ? JSON.stringify(h.previousValue) : undefined,
                newValue: h.newValue != null ? JSON.stringify(h.newValue) : undefined,
                performedBy: String(h.performedBy ?? ''),
                createdAt: String(h.createdAt ?? e.timestamp),
              });
            } else {
              iList.push(
                mapInteractionDto(e.item as unknown as BackendInteractionDto)
              );
            }
          }
          setHistoriesTab(hList);
          setInteractionsTab(iList);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 403) {
          setTabForbidden(true);
        } else {
          setTabError(
            err instanceof ApiError ? err.message : 'Failed to load tab data.'
          );
        }
      })
      .finally(() => {
        if (active) setTabLoading(false);
      });

    return () => {
      active = false;
    };
  }, [companyId, company, activeTab, tabTick]);

  const handleOwnerChange = async (nextOwnerId: string) => {
    if (!company || !canAssignCustomers) return;
    setVersionConflict(false);
    try {
      await companiesApi.updateCompany(company.id, {
        assignedEmployeeId: nextOwnerId || null,
        expectedVersion: version,
      });
      toast({ title: 'Company owner updated', variant: 'success' });
      reloadCompany();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.code === 'VERSION_CONFLICT') {
        setVersionConflict(true);
      }
      toast({
        title: 'Update failed',
        description: err instanceof ApiError ? err.message : 'Failed to update owner.',
        variant: 'error',
      });
    }
  };

  const handleSetPrimary = async (contact: Contact) => {
    try {
      await contactsApi.setPrimaryContact(contact.id);
      toast({ title: `${contact.fullName} set as primary`, variant: 'success' });
      setTabTick((t) => t + 1);
    } catch (err) {
      toast({
        title: 'Failed to set primary',
        description: err instanceof ApiError ? err.message : 'Try again.',
        variant: 'error',
      });
    }
  };

  const handleArchiveConfirm = async () => {
    if (!company) return;
    setArchiveError(null);
    try {
      if (company.isArchived) {
        await companiesApi.restoreCompany(company.id);
        toast({ title: 'Company restored', variant: 'success' });
      } else {
        await companiesApi.archiveCompany(company.id);
        toast({ title: 'Company archived', variant: 'success' });
      }
      setArchiveModalOpen(false);
      reloadCompany();
    } catch (err) {
      setArchiveError(
        err instanceof ApiError ? err.message : 'Operation blocked.'
      );
    }
  };

  const handleLogInteraction = async (interaction: CustomerInteraction) => {
    if (!company) return;
    try {
      await interactionsApi.createInteraction({
        entityType: 'Company',
        entityId: company.id,
        channel: interaction.channel,
        direction: interaction.direction,
        summary: interaction.summary,
        occurredAt: interaction.occurredAt,
      });
      toast({ title: 'Interaction logged', variant: 'success' });
      setTabTick((t) => t + 1);
    } catch (err) {
      toast({
        title: 'Failed to log interaction',
        description: err instanceof ApiError ? err.message : 'Try again.',
        variant: 'error',
      });
    }
  };

  if (!canViewCustomers || isForbidden) {
    return (
      <div className="mx-auto max-w-2xl rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-[var(--status-lost)]" />
        <h1 className="mt-3 text-lg font-bold text-[var(--text-primary)]">
          Access Restricted
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          You do not have permission to view this company.
        </p>
        <Link href="/customers" className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Customers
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

  if (error || !company) {
    return (
      <div className="mx-auto max-w-2xl rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-[var(--status-lost)]" />
        <h1 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
          {error ?? 'Company not found'}
        </h1>
        <div className="mt-4 flex justify-center gap-2">
          <Button variant="secondary" size="sm" onClick={reloadCompany} icon={<RefreshCw className="h-3.5 w-3.5" />}>
            Retry
          </Button>
          <Link href="/customers">
            <Button variant="secondary" size="sm">Back to Customers</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
        <Link href="/customers" className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]">
          <ArrowLeft className="h-3.5 w-3.5" /> Customers
        </Link>
        <span>/</span>
        <span className="font-medium text-[var(--text-primary)]">{company.companyName}</span>
      </div>

      <PageHeader
        title={company.companyName}
        subtitle={
          [company.industry, company.website].filter(Boolean).join(' · ') ||
          'Client organization'
        }
        primaryAction={
          <div className="flex flex-wrap items-center gap-2">
            {canAssignCustomers && (
              <div className="w-48">
                <Select
                  aria-label="Company owner"
                  value={company.assignedEmployeeId ?? ''}
                  onChange={(e) => void handleOwnerChange(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {employeeOptions.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            {canEditCustomers && (
              <Button
                variant="secondary"
                size="sm"
                icon={<Edit3 className="h-3.5 w-3.5" />}
                onClick={() => setEditCompanyOpen(true)}
              >
                Edit
              </Button>
            )}
            {canDeleteCustomers && (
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
                onClick={() => {
                  setArchiveError(null);
                  setArchiveModalOpen(true);
                }}
              >
                {company.isArchived ? 'Restore' : 'Archive'}
              </Button>
            )}
          </div>
        }
      />

      {versionConflict && (
        <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-xs text-[var(--status-lost)]">
          <span>This record was changed by someone else. Reload and try again.</span>
          <Button variant="secondary" size="sm" onClick={reloadCompany} icon={<RefreshCw className="h-3 w-3" />}>
            Reload
          </Button>
        </div>
      )}

      {archiveError && (
        <div
          role="alert"
          className="rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-xs text-[var(--status-lost)]"
        >
          {archiveError}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-[var(--border)]">
        {(
          [
            { key: 'contacts', label: 'Contacts', icon: Users },
            { key: 'deals', label: 'Deals', icon: Briefcase },
            { key: 'tasks', label: 'Tasks', icon: Clock },
            { key: 'activity', label: 'Activity & History', icon: History },
            ...(canViewCapa
              ? [{ key: 'issues' as const, label: 'Issues', icon: ShieldAlert }]
              : []),
          ] as Array<{ key: Company360Tab | 'issues'; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setActiveTab(tab.key);
                setTabLoading(true);
                setTabForbidden(false);
                setTabError(null);
              }}
              className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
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

      {/* Tab Body */}
      {activeTab === 'issues' ? (
        <CompanyIssuesTab
          companyId={companyId}
          companyName={company.companyName}
          timeZone={workspace.timeZone}
        />
      ) : tabForbidden ? (
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-[var(--status-lost)]" />
          <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
            Access Restricted
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            You do not have permission to view this tab.
          </p>
        </div>
      ) : tabError ? (
        <div className="rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 p-4 text-xs text-[var(--status-lost)]">
          {tabError}
        </div>
      ) : tabLoading ? (
        <div className="h-40 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]" />
      ) : activeTab === 'contacts' ? (
        <div className="space-y-3">
          {canCreateCustomers && !company.isArchived && (
            <div className="flex justify-end">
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
            </div>
          )}
          {contactsTab.length === 0 ? (
            <EmptyState
              title="No contacts yet"
              description="Add a primary contact for this company."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {contactsTab.map((row) => (
                <div
                  key={row.contact.id}
                  className="flex items-start justify-between rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {row.contact.fullName}
                      </span>
                      {row.contact.isPrimary && (
                        <StatusDot status="Primary" tone="qualified" />
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {row.contact.email}
                    </p>
                    <p className="text-xs tabular-nums text-[var(--text-muted)]">
                      {row.contact.phone}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {canEditCustomers && !row.contact.isPrimary && (
                      <button
                        type="button"
                        title="Set as primary contact"
                        onClick={() => void handleSetPrimary(row.contact)}
                        className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        <Star className="h-4 w-4" />
                      </button>
                    )}
                    {canEditCustomers && (
                      <button
                        type="button"
                        title="Edit contact"
                        onClick={() => {
                          setEditingContact(row);
                          setContactModalOpen(true);
                        }}
                        className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === 'deals' ? (
        dealsTab.length === 0 ? (
          <EmptyState
            title="No deals yet"
            description="Deals linked to this company will appear here."
          />
        ) : (
          <div className="space-y-2">
            {dealsTab.map((d) => {
              const id = d.id ?? d._id ?? '';
              return (
                <Link
                  key={id}
                  href={`/deals/${id}`}
                  className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4 hover:border-[var(--accent)]"
                >
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {d.dealName}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {d.serviceProduct ?? 'Deal'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusDot status={d.closureStatus} />
                    <span className="text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                      {formatCurrency(Number(d.dealValue ?? 0), workspace.currencyCode)}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )
      ) : activeTab === 'tasks' ? (
        tasksTab.length === 0 ? (
          <EmptyState
            title="No tasks yet"
            description="Tasks linked to this company will appear here."
          />
        ) : (
          <div className="space-y-2">
            {tasksTab.map((t) => {
              const id = t.id ?? t._id ?? '';
              const overdue = isTaskOverdue(t.dueAt, t.status, now);
              return (
                <div
                  key={id}
                  className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4"
                >
                  <div>
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      {t.taskTitle}
                    </p>
                    <p
                      className={`text-xs ${overdue ? 'text-[var(--status-lost)]' : 'text-[var(--text-muted)]'}`}
                    >
                      Due: {formatDateTime(t.dueAt, workspace.timeZone)}
                    </p>
                  </div>
                  <StatusDot status={t.status} />
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-3">
          {canEditCustomers && (
            <div className="flex justify-end">
              <Button
                variant="secondary"
                size="sm"
                icon={<MessageSquarePlus className="h-3.5 w-3.5" />}
                onClick={() => setInteractionModalOpen(true)}
              >
                Log Activity
              </Button>
            </div>
          )}
          <ActivityTimeline
            histories={historiesTab}
            interactions={interactionsTab}
            onLogInteraction={() => setInteractionModalOpen(true)}
            canLogInteraction={canEditCustomers && !company.isArchived}
          />
        </div>
      )}

      {editCompanyOpen && (
        <CompanyFormModal
          isOpen={editCompanyOpen}
          onClose={() => setEditCompanyOpen(false)}
          initialCompany={company}
          expectedVersion={version}
          onSaved={() => {
            toast({ title: 'Company updated', variant: 'success' });
            reloadCompany();
          }}
        />
      )}

      {contactModalOpen && (
        <ContactFormModal
          isOpen={contactModalOpen}
          onClose={() => {
            setContactModalOpen(false);
            setEditingContact(null);
          }}
          fixedCompanyId={company.id}
          initialContact={editingContact?.contact}
          expectedVersion={editingContact?.version ?? 0}
          onSaved={() => {
            toast({
              title: editingContact ? 'Contact updated' : 'Contact added',
              variant: 'success',
            });
            setTabTick((t) => t + 1);
          }}
        />
      )}

      {interactionModalOpen && (
        <InteractionModal
          isOpen={interactionModalOpen}
          onClose={() => setInteractionModalOpen(false)}
          entityType="Company"
          entityId={company.id}
          entityLabel={company.companyName}
          onSubmit={(i) => void handleLogInteraction(i)}
        />
      )}

      <ArchiveConfirmModal
        isOpen={archiveModalOpen}
        onClose={() => setArchiveModalOpen(false)}
        onConfirm={() => void handleArchiveConfirm()}
        entityType="Company"
        entityName={company.companyName}
        isCurrentlyArchived={company.isArchived}
      />
    </div>
  );
}

export default function Company360Page() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-[var(--text-secondary)]">
          Loading company...
        </div>
      }
    >
      <Company360Content />
    </Suspense>
  );
}
