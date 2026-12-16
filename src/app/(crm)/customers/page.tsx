'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Archive,
  Building2,
  Download,
  Edit3,
  ExternalLink,
  Filter,
  Globe,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Star,
  Users,
  X,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  canAccessRecord,
  getDirectReportIds,
  getScope,
  getSubordinateIds,
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import {
  addCompany,
  addContact,
  appendHistory,
  logInteraction,
  toggleArchiveCompany,
  toggleArchiveContact,
  updateCompany,
  updateContact,
} from '@/store/slices/crmSlice';
import { Company, Contact, CustomerInteraction, HistoryRecord } from '@/types/crm';
import { formatCurrency, formatRelativeTime } from '@/lib/formatters';
import {
  Button,
  Drawer,
  Input,
  PopoverMenu,
  RowActionsMenu,
  Select,
  StatusDot,
  Table,
  TableColumn,
  getInitials,
  useToast,
} from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import { ActivityTimeline } from '@/components/shared/ActivityTimeline';
import { InteractionModal } from '@/components/shared/InteractionModal';
import { CompanyFormModal } from '@/components/customers/CompanyFormModal';
import { ContactFormModal } from '@/components/customers/ContactFormModal';
import { getScopeVisibleEmployees } from '@/components/dashboard/dashboardFilters';

let companyHistorySeq = 1;
function createCompanyHistoryRecord(
  entityId: string,
  actionType: string,
  performedBy: string,
  previousValue?: string,
  newValue?: string
): HistoryRecord {
  const id = `hist_comp_${companyHistorySeq++}`;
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

type SavedView = 'all' | 'active' | 'archived';

function CustomersDirectoryContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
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
  const histories = useAppSelector((s) => s.crm.histories);
  const interactions = useAppSelector((s) => s.crm.interactions);

  const canViewCustomers = hasAction(permissions, 'Customers', 'View');
  const canCreateCustomers = hasAction(permissions, 'Customers', 'Create');
  const canEditCustomers = hasAction(permissions, 'Customers', 'Edit');
  const canDeleteCustomers = hasAction(permissions, 'Customers', 'Delete');
  const canAssignCustomers = hasAction(permissions, 'Customers', 'Assign');
  const canExportCustomers = hasAction(permissions, 'Customers', 'Export');
  const maxAllowedScope = getScope(permissions, 'Customers');

  const [activeTab, setActiveTab] = useState<'companies' | 'contacts'>(
    searchParams.get('contact') ? 'contacts' : 'companies'
  );
  const [savedView, setSavedView] = useState<SavedView>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [industryFilter, setIndustryFilter] = useState('all');
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [fixedContactCompanyId, setFixedContactCompanyId] = useState<string | undefined>(
    undefined
  );
  const [interactionModalOpen, setInteractionModalOpen] = useState(false);

  // URL-synced drawer state
  const openCompanyId = searchParams.get('company');
  const openContactId = searchParams.get('contact');

  const setDrawerQuery = (params: { company?: string | null; contact?: string | null }) => {
    const next = new URLSearchParams(searchParams.toString());
    if (params.company !== undefined) {
      if (params.company) {
        next.set('company', params.company);
        next.delete('contact');
      } else {
        next.delete('company');
      }
    }
    if (params.contact !== undefined) {
      if (params.contact) {
        next.set('contact', params.contact);
        next.delete('company');
      } else {
        next.delete('contact');
      }
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const selectedCompany = useMemo(
    () => (openCompanyId ? companies.find((c) => c.id === openCompanyId) ?? null : null),
    [companies, openCompanyId]
  );

  const selectedContact = useMemo(
    () => (openContactId ? contacts.find((c) => c.id === openContactId) ?? null : null),
    [contacts, openContactId]
  );

  const directReportIds = useMemo(
    () => getDirectReportIds(currentUser.id, reportingHierarchy, employees),
    [reportingHierarchy, employees, currentUser.id]
  );

  const subordinateIds = useMemo(
    () => getSubordinateIds(currentUser.id, reportingHierarchy, employees),
    [reportingHierarchy, employees, currentUser.id]
  );

  const accessibleEmployees = useMemo(
    () =>
      getScopeVisibleEmployees(
        employees,
        maxAllowedScope,
        currentUser.id,
        directReportIds,
        subordinateIds
      ),
    [employees, maxAllowedScope, currentUser.id, directReportIds, subordinateIds]
  );

  const effectiveOwnerFilter = useMemo(() => {
    if (ownerFilter === 'all') return 'all';
    return accessibleEmployees.some((e) => e.id === ownerFilter)
      ? ownerFilter
      : 'all';
  }, [ownerFilter, accessibleEmployees]);

  const industries = useMemo(() => {
    const set = new Set<string>();
    for (const c of companies) {
      if (c.industry) set.add(c.industry);
    }
    return Array.from(set).sort();
  }, [companies]);

  const filteredCompanies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return companies.filter((c) => {
      if (savedView === 'active' && c.isArchived) return false;
      if (savedView === 'archived' && !c.isArchived) return false;
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Customers',
          ownerId: c.createdBy,
          assignedToId: c.assignedEmployeeId,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (industryFilter !== 'all' && c.industry !== industryFilter) {
        return false;
      }
      if (
        effectiveOwnerFilter !== 'all' &&
        c.assignedEmployeeId !== effectiveOwnerFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${c.companyName} ${c.industry ?? ''} ${c.website ?? ''} ${
          c.location ?? ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    companies,
    savedView,
    permissions,
    reportingHierarchy,
    employees,
    currentUser.id,
    industryFilter,
    effectiveOwnerFilter,
    searchQuery,
  ]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const accessibleCompanyMap = new Map(
      companies
        .filter((c) =>
          canAccessRecord({
            permissions,
            currentUserId: currentUser.id,
            module: 'Customers',
            ownerId: c.createdBy,
            assignedToId: c.assignedEmployeeId,
            reportingHierarchy,
            employees,
          })
        )
        .map((c) => [c.id, c])
    );

    return contacts.filter((ct) => {
      if (savedView === 'active' && ct.isArchived) return false;
      if (savedView === 'archived' && !ct.isArchived) return false;
      const parentCompany = accessibleCompanyMap.get(ct.companyId);
      if (!parentCompany) return false;

      if (
        industryFilter !== 'all' &&
        parentCompany.industry !== industryFilter
      ) {
        return false;
      }
      if (
        effectiveOwnerFilter !== 'all' &&
        ct.assignedEmployeeId !== effectiveOwnerFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${ct.fullName} ${ct.email} ${ct.phone} ${
          ct.designation ?? ''
        } ${parentCompany.companyName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    contacts,
    companies,
    savedView,
    permissions,
    reportingHierarchy,
    employees,
    currentUser.id,
    industryFilter,
    effectiveOwnerFilter,
    searchQuery,
  ]);

  const activeTotalItems =
    activeTab === 'companies'
      ? filteredCompanies.length
      : filteredContacts.length;
  const totalPages = Math.max(1, Math.ceil(activeTotalItems / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginatedCompanies = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredCompanies.slice(start, start + pageSize);
  }, [filteredCompanies, safePage, pageSize]);

  const paginatedContacts = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredContacts.slice(start, start + pageSize);
  }, [filteredContacts, safePage, pageSize]);

  const getEmployeeName = (employeeId?: string) =>
    employees.find((e) => e.id === employeeId)?.fullName ?? 'Unassigned';

  const getCompanyName = (companyId: string) =>
    companies.find((c) => c.id === companyId)?.companyName ?? 'Unknown Company';

  const getPrimaryContact = (companyId: string) => {
    const companyContacts = contacts.filter(
      (ct) => !ct.isArchived && ct.companyId === companyId
    );
    return companyContacts.find((ct) => ct.isPrimary) ?? companyContacts[0];
  };

  const getCompanyDealStats = (companyId: string) => {
    const openDeals = deals.filter(
      (d) =>
        !d.isArchived &&
        d.companyId === companyId &&
        d.closureStatus === 'Open'
    );
    return {
      count: openDeals.length,
      value: openDeals.reduce((sum, d) => sum + d.dealValue, 0),
    };
  };

  const appendCompanyHistory = (
    entityId: string,
    actionType: string,
    previousValue?: string,
    newValue?: string
  ) => {
    const record = createCompanyHistoryRecord(
      entityId,
      actionType,
      currentUser.id,
      previousValue,
      newValue
    );
    dispatch(appendHistory(record));
  };

  const handleSaveCompany = (saved: Company) => {
    const existing = companies.find((c) => c.id === saved.id);
    if (existing) {
      dispatch(updateCompany(saved));
      appendCompanyHistory(
        saved.id,
        'Company Updated',
        `${existing.companyName} (${existing.industry ?? '—'})`,
        `${saved.companyName} (${saved.industry ?? '—'})`
      );
      toast({ title: 'Company updated', description: saved.companyName, variant: 'success' });
    } else {
      dispatch(addCompany(saved));
      appendCompanyHistory(
        saved.id,
        'Company Created',
        undefined,
        `${saved.companyName} (${saved.industry ?? 'Enterprise'})`
      );
      toast({ title: 'Company created', description: saved.companyName, variant: 'success' });
    }
  };

  const handleReassignCompanyOwner = (company: Company, newOwnerId: string) => {
    const prevOwner = getEmployeeName(company.assignedEmployeeId);
    const nextOwner = getEmployeeName(newOwnerId || undefined);
    dispatch(
      updateCompany({
        ...company,
        assignedEmployeeId: newOwnerId || undefined,
        updatedAt: new Date().toISOString(),
      })
    );
    appendCompanyHistory(company.id, 'Owner Reassigned', prevOwner, nextOwner);
    toast({
      title: 'Owner updated',
      description: `${company.companyName} assigned to ${nextOwner}`,
    });
  };

  const handleSaveContact = (saved: Contact) => {
    const exists = contacts.some((c) => c.id === saved.id);
    if (exists) {
      dispatch(updateContact(saved));
      toast({ title: 'Contact updated', description: saved.fullName, variant: 'success' });
    } else {
      dispatch(addContact(saved));
      toast({ title: 'Contact added', description: saved.fullName, variant: 'success' });
    }
  };

  const handleToggleArchive = (
    kind: 'company' | 'contact',
    id: string,
    name: string,
    currentlyArchived: boolean
  ) => {
    if (kind === 'company') {
      dispatch(toggleArchiveCompany(id));
      appendCompanyHistory(
        id,
        currentlyArchived ? 'Company Restored' : 'Company Archived',
        currentlyArchived ? 'Archived' : 'Active',
        currentlyArchived ? 'Active' : 'Archived'
      );
      toast({
        title: currentlyArchived ? 'Company restored' : 'Company archived',
        description: name,
        actionLabel: 'Undo',
        onAction: () => {
          dispatch(toggleArchiveCompany(id));
        },
      });
    } else {
      dispatch(toggleArchiveContact(id));
      toast({
        title: currentlyArchived ? 'Contact restored' : 'Contact archived',
        description: name,
        actionLabel: 'Undo',
        onAction: () => {
          dispatch(toggleArchiveContact(id));
        },
      });
    }
  };

  const handleExportCsv = () => {
    if (activeTab === 'companies') {
      const headers = ['Company Name', 'Industry', 'Location', 'Website', 'Owner', 'Open Deals'];
      const rows = filteredCompanies.map((c) => {
        const stats = getCompanyDealStats(c.id);
        return [
          c.companyName,
          c.industry ?? '',
          c.location ?? '',
          c.website ?? '',
          getEmployeeName(c.assignedEmployeeId),
          `${stats.count} (${formatCurrency(stats.value, workspace.currencyCode)})`,
        ];
      });
      const csv = [headers, ...rows]
        .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
        .join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'companies.csv';
      a.click();
      URL.revokeObjectURL(url);
    } else {
      const headers = ['Name', 'Designation', 'Email', 'Phone', 'Company', 'Owner'];
      const rows = filteredContacts.map((ct) => [
        ct.fullName,
        ct.designation ?? '',
        ct.email,
        ct.phone,
        getCompanyName(ct.companyId),
        getEmployeeName(ct.assignedEmployeeId),
      ]);
      const csv = [headers, ...rows]
        .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
        .join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'contacts.csv';
      a.click();
      URL.revokeObjectURL(url);
    }
    toast({ title: 'Exported CSV', variant: 'success' });
  };

  const ownerItems = useMemo(
    () => [
      { id: '', label: 'Unassigned', avatarInitials: '—' },
      ...accessibleEmployees.map((emp) => ({
        id: emp.id,
        label: emp.fullName,
        description: emp.designation,
        avatarInitials: getInitials(emp.fullName),
      })),
    ],
    [accessibleEmployees]
  );

  const companyColumns: TableColumn<Company>[] = [
    {
      key: 'name',
      header: 'Company',
      render: (c) => (
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate font-semibold text-[var(--text-primary)]">
              {c.companyName}
            </span>
            {c.isArchived && <StatusDot status="Archived" />}
          </div>
          {c.location && (
            <p className="truncate text-xs text-[var(--text-muted)]">{c.location}</p>
          )}
        </div>
      ),
    },
    {
      key: 'industry',
      header: 'Industry',
      render: (c) => (
        <span className="text-[var(--text-secondary)]">{c.industry ?? '—'}</span>
      ),
    },
    {
      key: 'primaryContact',
      header: 'Primary Contact',
      render: (c) => {
        const primary = getPrimaryContact(c.id);
        return primary ? (
          <div className="min-w-0">
            <span className="block truncate text-[var(--text-primary)]">
              {primary.fullName}
            </span>
            <span className="block truncate text-xs text-[var(--text-muted)]">
              {primary.email}
            </span>
          </div>
        ) : (
          <span className="text-[var(--text-muted)]">—</span>
        );
      },
    },
    {
      key: 'deals',
      header: 'Open Deals',
      align: 'right',
      render: (c) => {
        const stats = getCompanyDealStats(c.id);
        return (
          <span className="tabular-nums text-[var(--text-primary)]">
            {stats.count > 0
              ? `${stats.count} · ${formatCurrency(stats.value, workspace.currencyCode)}`
              : '—'}
          </span>
        );
      },
    },
    {
      key: 'owner',
      header: 'Owner',
      render: (c) => {
        const ownerName = getEmployeeName(c.assignedEmployeeId);
        if (!canAssignCustomers || c.isArchived) {
          return <span className="text-[var(--text-secondary)]">{ownerName}</span>;
        }
        return (
          <PopoverMenu
            searchable
            searchPlaceholder="Assign owner..."
            items={ownerItems}
            selectedId={c.assignedEmployeeId ?? ''}
            onSelect={(item) => handleReassignCompanyOwner(c, item.id)}
            trigger={
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-1.5 py-1 text-[13px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--border)]/50 hover:text-[var(--text-primary)] cursor-pointer"
              >
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent-tint)] text-[10px] font-semibold text-[var(--accent)]">
                  {getInitials(ownerName)}
                </span>
                <span className="truncate max-w-[120px]">{ownerName}</span>
              </button>
            }
          />
        );
      },
    },
    {
      key: 'updated',
      header: 'Updated',
      hideOnMobile: true,
      render: (c) => (
        <span className="text-xs text-[var(--text-muted)] tabular-nums">
          {formatRelativeTime(c.updatedAt, workspace.timeZone)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      width: '48px',
      hideOnMobile: true,
      render: (c) => {
        const items = [
          { id: 'view', label: 'Open 360° view', icon: <ExternalLink className="h-3.5 w-3.5" /> },
          ...(canEditCustomers && !c.isArchived
            ? [{ id: 'edit', label: 'Edit company', icon: <Edit3 className="h-3.5 w-3.5" /> }]
            : []),
          ...(canDeleteCustomers
            ? [
                {
                  id: 'archive',
                  label: c.isArchived ? 'Restore company' : 'Archive company',
                  icon: c.isArchived ? (
                    <RotateCcw className="h-3.5 w-3.5" />
                  ) : (
                    <Archive className="h-3.5 w-3.5" />
                  ),
                  danger: !c.isArchived,
                },
              ]
            : []),
        ];
        return (
          <RowActionsMenu
            items={items}
            onSelect={(item) => {
              if (item.id === 'view') {
                router.push(`/customers/${c.id}`);
              } else if (item.id === 'edit') {
                setEditingCompany(c);
                setCompanyModalOpen(true);
              } else if (item.id === 'archive') {
                handleToggleArchive('company', c.id, c.companyName, c.isArchived);
              }
            }}
          />
        );
      },
    },
  ];

  const contactColumns: TableColumn<Contact>[] = [
    {
      key: 'name',
      header: 'Contact',
      render: (ct) => (
        <div className="flex items-center gap-2 min-w-0">
          <span className="truncate font-semibold text-[var(--text-primary)]">
            {ct.fullName}
          </span>
          {ct.isPrimary && (
            <Star
              className="h-3.5 w-3.5 shrink-0 fill-[var(--status-proposal)] text-[var(--status-proposal)]"
              aria-label="Primary contact"
            />
          )}
          {ct.isArchived && <StatusDot status="Archived" />}
        </div>
      ),
    },
    {
      key: 'company',
      header: 'Company',
      render: (ct) => (
        <Link
          href={`/customers/${ct.companyId}`}
          onClick={(e) => e.stopPropagation()}
          className="text-[var(--accent)] hover:underline"
        >
          {getCompanyName(ct.companyId)}
        </Link>
      ),
    },
    {
      key: 'email',
      header: 'Email',
      render: (ct) => <span className="text-[var(--text-secondary)]">{ct.email}</span>,
    },
    {
      key: 'phone',
      header: 'Phone',
      hideOnMobile: true,
      render: (ct) => (
        <span className="text-[var(--text-secondary)] tabular-nums">{ct.phone}</span>
      ),
    },
    {
      key: 'owner',
      header: 'Owner',
      render: (ct) => (
        <span className="text-[var(--text-secondary)]">
          {getEmployeeName(ct.assignedEmployeeId)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      width: '48px',
      hideOnMobile: true,
      render: (ct) => {
        const items = [
          {
            id: 'company',
            label: 'View company',
            icon: <ExternalLink className="h-3.5 w-3.5" />,
          },
          ...(canEditCustomers && !ct.isArchived
            ? [{ id: 'edit', label: 'Edit contact', icon: <Edit3 className="h-3.5 w-3.5" /> }]
            : []),
          ...(canDeleteCustomers
            ? [
                {
                  id: 'archive',
                  label: ct.isArchived ? 'Restore contact' : 'Archive contact',
                  icon: ct.isArchived ? (
                    <RotateCcw className="h-3.5 w-3.5" />
                  ) : (
                    <Archive className="h-3.5 w-3.5" />
                  ),
                  danger: !ct.isArchived,
                },
              ]
            : []),
        ];
        return (
          <RowActionsMenu
            items={items}
            onSelect={(item) => {
              if (item.id === 'company') {
                router.push(`/customers/${ct.companyId}`);
              } else if (item.id === 'edit') {
                setEditingContact(ct);
                setFixedContactCompanyId(undefined);
                setContactModalOpen(true);
              } else if (item.id === 'archive') {
                handleToggleArchive('contact', ct.id, ct.fullName, ct.isArchived);
              }
            }}
          />
        );
      },
    },
  ];

  const clearFilters = () => {
    setSearchQuery('');
    setIndustryFilter('all');
    setOwnerFilter('all');
    setSavedView('active');
    setPage(1);
  };

  const hasActiveFilters =
    industryFilter !== 'all' || effectiveOwnerFilter !== 'all';

  const companyHistories = useMemo(() => {
    if (!selectedCompany) return [];
    return histories
      .filter((h) => h.entityType === 'Company' && h.entityId === selectedCompany.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [histories, selectedCompany]);

  const companyInteractions = useMemo(() => {
    if (!selectedCompany) return [];
    return interactions
      .filter((i) => i.entityType === 'Company' && i.entityId === selectedCompany.id)
      .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());
  }, [interactions, selectedCompany]);

  const handleLogCompanyInteraction = (interaction: CustomerInteraction) => {
    dispatch(logInteraction(interaction));
    toast({ title: 'Interaction logged', variant: 'success' });
  };

  if (!canViewCustomers) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Access Restricted"
        description="You do not have permission to view Customers."
      />
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Customers"
        subtitle="Manage companies and the contacts you work with."
        actionLabel={
          canCreateCustomers
            ? activeTab === 'companies'
              ? 'New Company'
              : 'Add Contact'
            : undefined
        }
        actionIcon={<Plus className="h-4 w-4" />}
        onAction={
          canCreateCustomers
            ? () => {
                if (activeTab === 'companies') {
                  setEditingCompany(null);
                  setCompanyModalOpen(true);
                } else {
                  setEditingContact(null);
                  setFixedContactCompanyId(undefined);
                  setContactModalOpen(true);
                }
              }
            : undefined
        }
        secondarySlot={
          canExportCustomers ? (
            <Button
              variant="secondary"
              size="md"
              icon={<Download className="h-3.5 w-3.5" />}
              onClick={handleExportCsv}
            >
              Export
            </Button>
          ) : undefined
        }
      />

      {/* Entity Switcher & Saved Views */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-0.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('companies');
              setPage(1);
            }}
            className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
              activeTab === 'companies'
                ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            Companies
            <span className="text-xs tabular-nums opacity-80">
              {filteredCompanies.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('contacts');
              setPage(1);
            }}
            className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
              activeTab === 'contacts'
                ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Contacts
            <span className="text-xs tabular-nums opacity-80">
              {filteredContacts.length}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          {(['active', 'all', 'archived'] as SavedView[]).map((view) => (
            <button
              key={view}
              type="button"
              onClick={() => {
                setSavedView(view);
                setPage(1);
              }}
              className={`rounded-[var(--radius-sm)] px-2.5 py-1.5 text-[13px] font-medium capitalize transition-colors cursor-pointer ${
                savedView === view
                  ? 'bg-[var(--surface-subtle)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]/60 hover:text-[var(--text-primary)]'
              }`}
            >
              {view}
            </button>
          ))}
        </div>
      </div>

      {/* Single Search + Filter Popover */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full sm:w-72">
          <Input
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder={
              activeTab === 'companies'
                ? 'Search companies, industry, location...'
                : 'Search contacts, email, company...'
            }
            leftIcon={<Search className="h-3.5 w-3.5" />}
          />
        </div>

        <PopoverMenu
          align="left"
          widthClassName="w-72"
          trigger={
            <Button
              variant="secondary"
              size="md"
              icon={<Filter className="h-3.5 w-3.5" />}
            >
              Filter
              {hasActiveFilters && (
                <span className="ml-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-semibold text-[var(--accent-foreground)]">
                  {(industryFilter !== 'all' ? 1 : 0) +
                    (effectiveOwnerFilter !== 'all' ? 1 : 0)}
                </span>
              )}
            </Button>
          }
        >
          <div className="space-y-3 p-1">
            <Select
              label="Industry"
              value={industryFilter}
              onChange={(e) => {
                setIndustryFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All industries</option>
              {industries.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </Select>

            <Select
              label="Owner"
              value={effectiveOwnerFilter}
              onChange={(e) => {
                setOwnerFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All owners</option>
              {accessibleEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName}
                </option>
              ))}
            </Select>

            {hasActiveFilters && (
              <div className="flex justify-end pt-1">
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  Reset filters
                </Button>
              </div>
            )}
          </div>
        </PopoverMenu>

        {/* Active Filter Chips */}
        {industryFilter !== 'all' && (
          <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text-primary)]">
            Industry: {industryFilter}
            <button
              type="button"
              onClick={() => setIndustryFilter('all')}
              aria-label="Remove industry filter"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        )}
        {effectiveOwnerFilter !== 'all' && (
          <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text-primary)]">
            Owner: {getEmployeeName(effectiveOwnerFilter)}
            <button
              type="button"
              onClick={() => setOwnerFilter('all')}
              aria-label="Remove owner filter"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        )}
      </div>

      {/* Data Table */}
      {activeTab === 'companies' ? (
        <div className="overflow-hidden rounded-[var(--radius-md)]">
          <Table
            data={paginatedCompanies}
            columns={companyColumns}
            rowKey={(c) => c.id}
            selectedRowId={openCompanyId}
            onRowClick={(c) => setDrawerQuery({ company: c.id })}
            emptyState={
              <EmptyState
                icon={Building2}
                title="No companies match these filters."
                description="Try adjusting your search or filter criteria, or add a new company."
                actionLabel="Clear filters"
                onAction={clearFilters}
              />
            }
          />
          {filteredCompanies.length > 0 && (
            <Pagination
              page={safePage}
              pageSize={pageSize}
              totalItems={filteredCompanies.length}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-[var(--radius-md)]">
          <Table
            data={paginatedContacts}
            columns={contactColumns}
            rowKey={(ct) => ct.id}
            selectedRowId={openContactId}
            onRowClick={(ct) => setDrawerQuery({ contact: ct.id })}
            emptyState={
              <EmptyState
                icon={Users}
                title="No contacts match these filters."
                description="Try adjusting your search or filter criteria, or add a new contact."
                actionLabel="Clear filters"
                onAction={clearFilters}
              />
            }
          />
          {filteredContacts.length > 0 && (
            <Pagination
              page={safePage}
              pageSize={pageSize}
              totalItems={filteredContacts.length}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          )}
        </div>
      )}

      {/* Company Detail Drawer (480px, URL synced) */}
      <Drawer
        open={Boolean(selectedCompany)}
        onClose={() => setDrawerQuery({ company: null })}
        title={selectedCompany?.companyName ?? ''}
        subtitle={
          selectedCompany
            ? `${selectedCompany.industry ?? 'Company'} · ${
                selectedCompany.location ?? 'No location'
              }`
            : undefined
        }
        headerActions={
          selectedCompany && (
            <Link
              href={`/customers/${selectedCompany.id}`}
              className="inline-flex h-8 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
            >
              360° View
              <ExternalLink className="h-3 w-3" />
            </Link>
          )
        }
        footer={
          selectedCompany && (
            <>
              {canEditCustomers && !selectedCompany.isArchived && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setEditingCompany(selectedCompany);
                    setCompanyModalOpen(true);
                  }}
                >
                  Edit Company
                </Button>
              )}
              {canCreateCustomers && !selectedCompany.isArchived && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setEditingContact(null);
                    setFixedContactCompanyId(selectedCompany.id);
                    setContactModalOpen(true);
                  }}
                >
                  Add Contact
                </Button>
              )}
            </>
          )
        }
      >
        {selectedCompany && (
          <div className="space-y-5">
            {/* Key Fields */}
            <div className="grid grid-cols-2 gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 text-[13px]">
              <div>
                <p className="text-xs text-[var(--text-muted)]">Owner</p>
                <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                  {getEmployeeName(selectedCompany.assignedEmployeeId)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">Open Pipeline</p>
                <p className="mt-0.5 font-medium text-[var(--text-primary)] tabular-nums">
                  {(() => {
                    const stats = getCompanyDealStats(selectedCompany.id);
                    return `${stats.count} deals · ${formatCurrency(
                      stats.value,
                      workspace.currencyCode
                    )}`;
                  })()}
                </p>
              </div>
              {selectedCompany.website && (
                <div className="col-span-2 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                  <Globe className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <a
                    href={selectedCompany.website}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[var(--accent)] hover:underline truncate"
                  >
                    {selectedCompany.website}
                  </a>
                </div>
              )}
              {selectedCompany.location && (
                <div className="col-span-2 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                  <MapPin className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span>{selectedCompany.location}</span>
                </div>
              )}
            </div>

            {/* Contacts */}
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Contacts
              </h3>
              <div className="divide-y divide-[var(--border)] rounded-[var(--radius-md)] border border-[var(--border)]">
                {contacts
                  .filter((ct) => !ct.isArchived && ct.companyId === selectedCompany.id)
                  .map((ct) => (
                    <div
                      key={ct.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 text-[13px]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[var(--text-primary)]">
                          {ct.fullName}
                        </p>
                        <p className="truncate text-xs text-[var(--text-muted)]">
                          {ct.designation ? `${ct.designation} · ` : ''}
                          {ct.email}
                        </p>
                      </div>
                      {ct.isPrimary && (
                        <span className="text-[11px] font-medium text-[var(--accent)]">
                          Primary
                        </span>
                      )}
                    </div>
                  ))}
                {contacts.filter(
                  (ct) => !ct.isArchived && ct.companyId === selectedCompany.id
                ).length === 0 && (
                  <p className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                    No contacts linked yet.
                  </p>
                )}
              </div>
            </div>

            {/* Activity Timeline */}
            <ActivityTimeline
              histories={companyHistories}
              interactions={companyInteractions}
              canLogInteraction={!selectedCompany.isArchived}
              onLogInteraction={() => setInteractionModalOpen(true)}
            />
          </div>
        )}
      </Drawer>

      {/* Contact Detail Drawer */}
      <Drawer
        open={Boolean(selectedContact)}
        onClose={() => setDrawerQuery({ contact: null })}
        title={selectedContact?.fullName ?? ''}
        subtitle={
          selectedContact
            ? `${selectedContact.designation ?? 'Contact'} · ${getCompanyName(
                selectedContact.companyId
              )}`
            : undefined
        }
        footer={
          selectedContact && (
            <>
              <Link
                href={`/customers/${selectedContact.companyId}`}
                className="inline-flex h-8 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
              >
                Open Company
              </Link>
              {canEditCustomers && !selectedContact.isArchived && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setEditingContact(selectedContact);
                    setFixedContactCompanyId(undefined);
                    setContactModalOpen(true);
                  }}
                >
                  Edit Contact
                </Button>
              )}
            </>
          )
        }
      >
        {selectedContact && (
          <div className="space-y-4">
            <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-4 text-[13px]">
              <div>
                <p className="text-xs text-[var(--text-muted)]">Email</p>
                <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                  {selectedContact.email}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">Phone</p>
                <p className="mt-0.5 font-medium text-[var(--text-primary)] tabular-nums">
                  {selectedContact.phone}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">Owner</p>
                <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                  {getEmployeeName(selectedContact.assignedEmployeeId)}
                </p>
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Modals */}
      {companyModalOpen && (
        <CompanyFormModal
          isOpen={companyModalOpen}
          onClose={() => setCompanyModalOpen(false)}
          initialCompany={editingCompany}
          assignableEmployees={accessibleEmployees}
          onSave={handleSaveCompany}
        />
      )}

      {contactModalOpen && (
        <ContactFormModal
          isOpen={contactModalOpen}
          onClose={() => setContactModalOpen(false)}
          initialContact={editingContact}
          companies={companies}
          fixedCompanyId={fixedContactCompanyId}
          assignableEmployees={accessibleEmployees}
          onSave={handleSaveContact}
        />
      )}

      {interactionModalOpen && selectedCompany && (
        <InteractionModal
          isOpen={interactionModalOpen}
          onClose={() => setInteractionModalOpen(false)}
          entityType="Company"
          entityId={selectedCompany.id}
          entityLabel={selectedCompany.companyName}
          onSubmit={handleLogCompanyInteraction}
        />
      )}
    </div>
  );
}

export default function CustomersDirectoryPage() {
  return (
    <Suspense fallback={<div className="p-4 text-sm text-[var(--text-muted)]">Loading customers...</div>}>
      <CustomersDirectoryContent />
    </Suspense>
  );
}
