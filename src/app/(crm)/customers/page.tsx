'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Archive,
  Building2,
  Edit3,
  Eye,
  Globe,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Star,
  Users,
} from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import { Company, Contact } from '@/types/crm';
import {
  companiesApi,
  CompanyWithMeta,
  mapCompanyDto,
} from '@/lib/api/companies';
import {
  contactsApi,
  ContactWithVersion,
  mapContactDto,
} from '@/lib/api/contacts';
import { ApiError } from '@/lib/api/client';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import {
  Button,
  Input,
  PopoverMenuItem,
  RowActionsMenu,
  StatusDot,
  Table,
  TableColumn,
  TableSkeleton,
  useToast,
} from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import { CompanyFormModal } from '@/components/customers/CompanyFormModal';
import { ContactFormModal } from '@/components/customers/ContactFormModal';
import { ArchiveConfirmModal } from '@/components/shared/ArchiveConfirmModal';
import { MutationBanner } from '@/components/shared/MutationBanner';
import { useMutationFeedback } from '@/hooks/useMutationFeedback';

function CustomersDirectoryContent() {
  const router = useRouter();
  const { toast } = useToast();

  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);
  const { employees: employeeOptions } = useEmployeeOptions();

  const canViewCustomers = hasAction(permissions, 'Customers', 'View');
  const canCreateCustomers = hasAction(permissions, 'Customers', 'Create');
  const canEditCustomers = hasAction(permissions, 'Customers', 'Edit');
  const canDeleteCustomers = hasAction(permissions, 'Customers', 'Delete');

  const [activeTab, setActiveTab] = useState<'companies' | 'contacts'>('companies');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [companies, setCompanies] = useState<CompanyWithMeta[]>([]);
  const [contacts, setContacts] = useState<ContactWithVersion[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<CompanyWithMeta | null>(null);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<ContactWithVersion | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<
    | { kind: 'company'; record: Company }
    | { kind: 'contact'; record: Contact }
    | null
  >(null);
  const { bannerError, clearBannerError, reportError, reportSuccess } =
    useMutationFeedback();

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const reload = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setIsForbidden(false);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!canViewCustomers) return;

    let active = true;
    if (activeTab === 'companies') {
      companiesApi
        .listCompanies({
          page,
          limit: pageSize,
          search: debouncedSearch || undefined,
          isArchived: showArchived,
        })
        .then(({ items, meta }) => {
          if (!active) return;
          setCompanies(items.map(mapCompanyDto));
          setTotalItems(meta.total);
          setError(null);
          setIsForbidden(false);
        })
        .catch((err) => {
          if (!active) return;
          if (err instanceof ApiError && err.status === 403) setIsForbidden(true);
          else setError(err instanceof ApiError ? err.message : 'Failed to load companies.');
        })
        .finally(() => {
          if (active) setIsLoading(false);
        });
    } else {
      contactsApi
        .listContacts({
          page,
          limit: pageSize,
          search: debouncedSearch || undefined,
          isArchived: showArchived,
        })
        .then(({ items, meta }) => {
          if (!active) return;
          setContacts(items.map(mapContactDto));
          setTotalItems(meta.total);
          setError(null);
          setIsForbidden(false);
        })
        .catch((err) => {
          if (!active) return;
          if (err instanceof ApiError && err.status === 403) setIsForbidden(true);
          else setError(err instanceof ApiError ? err.message : 'Failed to load contacts.');
        })
        .finally(() => {
          if (active) setIsLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [canViewCustomers, activeTab, page, pageSize, debouncedSearch, showArchived, reloadTick]);

  const employeeMap = useMemo(
    () => new Map(employeeOptions.map((e) => [e.id, e])),
    [employeeOptions]
  );

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    try {
      if (archiveTarget.kind === 'company') {
        const company = archiveTarget.record;
        if (company.isArchived) {
          await companiesApi.restoreCompany(company.id);
          reportSuccess(`Restored "${company.companyName}"`);
        } else {
          await companiesApi.archiveCompany(company.id);
          reportSuccess(`Archived "${company.companyName}"`);
        }
      } else {
        const contact = archiveTarget.record;
        if (contact.isArchived) {
          await contactsApi.restoreContact(contact.id);
          reportSuccess(`Restored "${contact.fullName}"`);
        } else {
          await contactsApi.archiveContact(contact.id);
          reportSuccess(`Archived "${contact.fullName}"`);
        }
      }
      setArchiveTarget(null);
      reload();
    } catch (err) {
      setArchiveTarget(null);
      reportError(err, 'Operation failed.', 'Action blocked');
    }
  };

  const handleSetPrimary = async (contact: Contact) => {
    try {
      await contactsApi.setPrimaryContact(contact.id);
      reportSuccess(`${contact.fullName} set as primary`);
      reload();
    } catch (err) {
      reportError(err, 'Failed to update primary contact.', 'Action failed');
    }
  };

  const companyColumns: TableColumn<CompanyWithMeta>[] = [
    {
      key: 'name',
      header: 'Company',
      render: (row) => (
        <div className="flex flex-col py-0.5">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[var(--text-primary)]">
              {row.company.companyName}
            </span>
            {row.company.isArchived && <StatusDot status="Archived" tone="muted" />}
          </div>
          {row.company.website && (
            <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
              <Globe className="h-3 w-3" /> {row.company.website}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'industry',
      header: 'Industry',
      hideOnMobile: true,
      render: (row) => (
        <span className="text-[13px] text-[var(--text-secondary)]">
          {row.company.industry || '—'}
        </span>
      ),
    },
    {
      key: 'contacts',
      header: 'Contacts',
      align: 'right',
      render: (row) => (
        <span className="tabular-nums text-[var(--text-secondary)]">
          {row.contactCount}
        </span>
      ),
    },
    {
      key: 'deals',
      header: 'Active Deals',
      align: 'right',
      render: (row) => (
        <span className="tabular-nums text-[var(--text-secondary)]">
          {row.activeDealCount}
        </span>
      ),
    },
    {
      key: 'owner',
      header: 'Owner',
      hideOnMobile: true,
      render: (row) => (
        <span className="text-[13px] text-[var(--text-secondary)]">
          {row.company.assignedEmployeeId
            ? employeeMap.get(row.company.assignedEmployeeId)?.fullName ?? '—'
            : 'Unassigned'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      width: '52px',
      render: (row) => {
        const items: PopoverMenuItem[] = [
          { id: 'view', label: 'View 360°', icon: <Eye className="h-3.5 w-3.5" /> },
        ];
        if (canEditCustomers) {
          items.push({ id: 'edit', label: 'Edit', icon: <Edit3 className="h-3.5 w-3.5" /> });
        }
        if (canDeleteCustomers) {
          items.push({
            id: 'archive',
            label: row.company.isArchived ? 'Restore' : 'Archive',
            icon: row.company.isArchived ? (
              <RotateCcw className="h-3.5 w-3.5" />
            ) : (
              <Archive className="h-3.5 w-3.5" />
            ),
            danger: !row.company.isArchived,
          });
        }
        return (
          <RowActionsMenu
            items={items}
            ariaLabel={`Actions for ${row.company.companyName}`}
            onSelect={(item) => {
              if (item.id === 'view') router.push(`/customers/${row.company.id}`);
              else if (item.id === 'edit') {
                setEditingCompany(row);
                setCompanyModalOpen(true);
              } else if (item.id === 'archive') {
                setArchiveTarget({ kind: 'company', record: row.company });
              }
            }}
          />
        );
      },
    },
  ];

  const contactColumns: TableColumn<ContactWithVersion>[] = [
    {
      key: 'name',
      header: 'Contact',
      render: (row) => (
        <div className="flex flex-col py-0.5">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[var(--text-primary)]">
              {row.contact.fullName}
            </span>
            {row.contact.isPrimary && (
              <span className="inline-flex items-center gap-1 rounded bg-[var(--accent-tint)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                <Star className="h-2.5 w-2.5 fill-current" /> Primary
              </span>
            )}
            {row.contact.isArchived && <StatusDot status="Archived" tone="muted" />}
          </div>
          {row.contact.companyName && (
            <span className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--text-muted)] md:hidden">
              <Building2 className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {row.contact.companyName}
                {row.contact.companyIsArchived ? ' (archived)' : ''}
              </span>
            </span>
          )}
          <span className="text-xs text-[var(--text-muted)]">
            {row.contact.email}
          </span>
        </div>
      ),
    },
    {
      key: 'company',
      header: 'Company',
      hideOnMobile: true,
      render: (row) => {
        if (!row.contact.companyId || !row.contact.companyName) {
          return <span className="text-xs text-[var(--text-muted)]">—</span>;
        }
        const label = row.contact.companyIsArchived
          ? `${row.contact.companyName} (archived)`
          : row.contact.companyName;
        return (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              router.push(`/customers/${row.contact.companyId}`);
            }}
            className="inline-flex max-w-[220px] items-center gap-1.5 text-[13px] text-[var(--text-muted)] hover:text-[var(--accent)] hover:underline cursor-pointer"
          >
            <Building2 className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        );
      },
    },
    {
      key: 'phone',
      header: 'Phone',
      hideOnMobile: true,
      render: (row) => (
        <span className="tabular-nums text-[13px] text-[var(--text-secondary)]">
          {row.contact.phone || '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      width: '52px',
      render: (row) => {
        const items: PopoverMenuItem[] = [];
        if (row.contact.companyId) {
          items.push({
            id: 'company',
            label: 'Open company',
            icon: <Building2 className="h-3.5 w-3.5" />,
          });
        }
        if (canEditCustomers && !row.contact.isPrimary && !row.contact.isArchived) {
          items.push({
            id: 'primary',
            label: 'Set as primary',
            icon: <Star className="h-3.5 w-3.5" />,
          });
        }
        if (canEditCustomers) {
          items.push({
            id: 'edit',
            label: 'Edit',
            icon: <Edit3 className="h-3.5 w-3.5" />,
          });
        }
        if (canDeleteCustomers) {
          items.push({
            id: 'archive',
            label: row.contact.isArchived ? 'Restore' : 'Archive',
            icon: row.contact.isArchived ? (
              <RotateCcw className="h-3.5 w-3.5" />
            ) : (
              <Archive className="h-3.5 w-3.5" />
            ),
            danger: !row.contact.isArchived,
          });
        }
        return (
          <RowActionsMenu
            items={items}
            ariaLabel={`Actions for ${row.contact.fullName}`}
            onSelect={(item) => {
              if (item.id === 'company' && row.contact.companyId) {
                router.push(`/customers/${row.contact.companyId}`);
              } else if (item.id === 'primary') {
                void handleSetPrimary(row.contact);
              } else if (item.id === 'edit') {
                setEditingContact(row);
                setContactModalOpen(true);
              } else if (item.id === 'archive') {
                setArchiveTarget({ kind: 'contact', record: row.contact });
              }
            }}
          />
        );
      },
    },
  ];

  if (!canViewCustomers || isForbidden) {
    return (
      <div className="mx-auto max-w-2xl rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-[var(--status-lost)]" />
        <h1 className="mt-3 text-lg font-bold text-[var(--text-primary)]">
          Access Restricted
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          You do not have <strong>Customers: View</strong> permission.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Customers"
        subtitle={`Manage client companies and contacts in ${workspace.companyName}.`}
        primaryAction={
          canCreateCustomers ? (
            <Button
              variant="primary"
              size="md"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => {
                if (activeTab === 'companies') {
                  setEditingCompany(null);
                  setCompanyModalOpen(true);
                } else {
                  setEditingContact(null);
                  setContactModalOpen(true);
                }
              }}
            >
              {activeTab === 'companies' ? 'New Company' : 'New Contact'}
            </Button>
          ) : undefined
        }
        secondarySlot={
          <div className="inline-flex rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setActiveTab('companies');
                setPage(1);
                setIsLoading(true);
              }}
              className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-3 py-1.5 font-medium cursor-pointer ${
                activeTab === 'companies'
                  ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Companies
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('contacts');
                setPage(1);
                setIsLoading(true);
              }}
              className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-3 py-1.5 font-medium cursor-pointer ${
                activeTab === 'contacts'
                  ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Contacts
            </button>
          </div>
        }
      />

      <MutationBanner message={bannerError} onDismiss={clearBannerError} />

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-xs text-[var(--status-lost)]"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" /> {error}
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={reload}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Retry
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="min-w-[240px] flex-1">
          <Input
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder={
              activeTab === 'companies'
                ? 'Search companies by name or industry...'
                : 'Search contacts by name or email...'
            }
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
        <Button
          variant={showArchived ? 'primary' : 'secondary'}
          size="md"
          icon={<Archive className="h-3.5 w-3.5" />}
          onClick={() => {
            setShowArchived((prev) => !prev);
            setPage(1);
            setIsLoading(true);
          }}
        >
          {showArchived ? 'Showing Archived' : 'Show Archived'}
        </Button>
      </div>

      {isLoading ? (
        <TableSkeleton rows={6} columns={activeTab === 'companies' ? 5 : 3} />
      ) : activeTab === 'companies' ? (
        <div className="space-y-3">
          <Table
            data={companies}
            columns={companyColumns}
            rowKey={(r) => r.company.id}
            onRowClick={(r) => router.push(`/customers/${r.company.id}`)}
            emptyState={
              <EmptyState
                title="No companies found"
                description="Try adjusting your search or create a new company."
              />
            }
          />
          {totalItems > 0 && (
            <Pagination
              page={page}
              pageSize={pageSize}
              totalItems={totalItems}
              onPageChange={setPage}
              onPageSizeChange={(next) => {
                setPageSize(next);
                setPage(1);
              }}
            />
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <Table
            data={contacts}
            columns={contactColumns}
            rowKey={(r) => r.contact.id}
            emptyState={
              <EmptyState
                title="No contacts found"
                description="Try adjusting your search or add a new contact."
              />
            }
          />
          {totalItems > 0 && (
            <Pagination
              page={page}
              pageSize={pageSize}
              totalItems={totalItems}
              onPageChange={setPage}
              onPageSizeChange={(next) => {
                setPageSize(next);
                setPage(1);
              }}
            />
          )}
        </div>
      )}

      {companyModalOpen && (
        <CompanyFormModal
          isOpen={companyModalOpen}
          onClose={() => {
            setCompanyModalOpen(false);
            setEditingCompany(null);
          }}
          initialCompany={editingCompany?.company}
          expectedVersion={editingCompany?.version ?? 0}
          onSaved={() => {
            toast({
              title: editingCompany ? 'Company updated' : 'Company created',
              variant: 'success',
            });
            reload();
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
          initialContact={editingContact?.contact}
          expectedVersion={editingContact?.version ?? 0}
          onSaved={() => {
            toast({
              title: editingContact ? 'Contact updated' : 'Contact added',
              variant: 'success',
            });
            reload();
          }}
        />
      )}
      {archiveTarget && (
        <ArchiveConfirmModal
          isOpen={Boolean(archiveTarget)}
          onClose={() => setArchiveTarget(null)}
          onConfirm={handleConfirmArchive}
          entityType={archiveTarget.kind === 'company' ? 'Company' : 'Contact'}
          entityName={
            archiveTarget.kind === 'company'
              ? archiveTarget.record.companyName
              : archiveTarget.record.fullName
          }
          isCurrentlyArchived={archiveTarget.record.isArchived}
        />
      )}
    </div>
  );
}

export default function CustomersPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-[var(--text-secondary)]">
          Loading customers...
        </div>
      }
    >
      <CustomersDirectoryContent />
    </Suspense>
  );
}
