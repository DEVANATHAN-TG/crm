'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  Building2,
  Download,
  Edit3,
  Eye,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Star,
  Users,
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
  toggleArchiveCompany,
  toggleArchiveContact,
  updateCompany,
  updateContact,
} from '@/store/slices/crmSlice';
import { Company, Contact, HistoryRecord } from '@/types/crm';
import { formatCurrency, formatRelativeTime } from '@/lib/formatters';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { PermissionGate } from '@/components/shared/PermissionGate';
import { ArchiveConfirmModal } from '@/components/shared/ArchiveConfirmModal';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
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

export default function CustomersDirectoryPage() {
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
  const histories = useAppSelector((s) => s.crm.histories);

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const canViewCustomers = hasAction(permissions, 'Customers', 'View');
  const canAssignCustomers = hasAction(permissions, 'Customers', 'Assign');
  const maxAllowedScope = getScope(permissions, 'Customers');

  const [activeTab, setActiveTab] = useState<'companies' | 'contacts'>(
    'companies'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [industryFilter, setIndustryFilter] = useState('all');
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);

  const [archiveTarget, setArchiveTarget] = useState<{
    kind: 'company' | 'contact';
    id: string;
    name: string;
    isArchived: boolean;
  } | null>(null);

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

  // Filtered Companies for table
  const filteredCompanies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return companies.filter((c) => {
      if (c.isArchived !== showArchived) return false;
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
        const hay = `${c.companyName} ${c.industry ?? ''} ${c.website ?? ''
          } ${c.location ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    companies,
    showArchived,
    permissions,
    reportingHierarchy,
    employees,
    currentUser.id,
    industryFilter,
    effectiveOwnerFilter,
    searchQuery,
  ]);

  // Filtered Contacts for table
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
      if (ct.isArchived !== showArchived) return false;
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
        const hay = `${ct.fullName} ${ct.email} ${ct.phone} ${ct.designation ?? ''
          } ${parentCompany.companyName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    contacts,
    companies,
    showArchived,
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
    } else {
      dispatch(addCompany(saved));
      appendCompanyHistory(
        saved.id,
        'Company Created',
        undefined,
        `${saved.companyName} (${saved.industry ?? 'Enterprise'})`
      );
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
    appendCompanyHistory(
      company.id,
      'Owner Reassigned',
      prevOwner,
      nextOwner
    );
  };

  const handleSaveContact = (saved: Contact) => {
    const exists = contacts.some((c) => c.id === saved.id);
    if (exists) {
      dispatch(updateContact(saved));
    } else {
      dispatch(addContact(saved));
    }
  };

  const handleConfirmArchiveToggle = () => {
    if (!archiveTarget) return;
    const nextArchived = !archiveTarget.isArchived;

    if (archiveTarget.kind === 'company') {
      dispatch(toggleArchiveCompany(archiveTarget.id));
      appendCompanyHistory(
        archiveTarget.id,
        nextArchived ? 'Company Soft-Archived' : 'Company Restored',
        `isArchived: ${archiveTarget.isArchived}`,
        `isArchived: ${nextArchived}`
      );
    } else {
      dispatch(toggleArchiveContact(archiveTarget.id));
    }
    setArchiveTarget(null);
  };

  const handleExportCsv = () => {
    const headers =
      activeTab === 'companies'
        ? [
          'ID',
          'Company Name',
          'Industry',
          'Location',
          'Website',
          'Owner',
          'Archived',
          'Updated At',
        ]
        : [
          'ID',
          'Full Name',
          'Designation',
          'Email',
          'Phone',
          'Company',
          'Primary',
          'Owner',
          'Archived',
        ];

    const rows =
      activeTab === 'companies'
        ? filteredCompanies.map((c) => [
          c.id,
          c.companyName,
          c.industry ?? '',
          c.location ?? '',
          c.website ?? '',
          getEmployeeName(c.assignedEmployeeId),
          String(c.isArchived),
          c.updatedAt,
        ])
        : filteredContacts.map((ct) => {
          const compName =
            companies.find((c) => c.id === ct.companyId)?.companyName ?? '';
          return [
            ct.id,
            ct.fullName,
            ct.designation ?? '',
            ct.email,
            ct.phone,
            compName,
            String(Boolean(ct.isPrimary)),
            getEmployeeName(ct.assignedEmployeeId),
            String(ct.isArchived),
          ];
        });

    const csv = [headers, ...rows]
      .map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${workspace.slug}-${activeTab}-export.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (!canViewCustomers) {
    return (
      <div className="mx-auto mt-12 max-w-lg rounded-xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">Access Restricted</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          You do not have{' '}
          <span className="font-semibold">Customers: View</span> permission in{' '}
          {workspace.companyName}.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Customers (Companies & Contacts)
          </h1>
          <p className="text-sm text-slate-500">
            Manage client organizations, stakeholder contacts, and 360° account
            histories ·{' '}
            <span className="font-medium text-slate-700">
              {histories.filter((h) => h.entityType === 'Company').length}
            </span>{' '}
            company history events
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PermissionGate module="Customers" action="Export">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </PermissionGate>

          <PermissionGate module="Customers" action="Create">
            {activeTab === 'companies' ? (
              <button
                type="button"
                onClick={() => {
                  setEditingCompany(null);
                  setCompanyModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" />
                New Company
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditingContact(null);
                  setContactModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" />
                New Contact
              </button>
            )}
          </PermissionGate>
        </div>
      </div>

      {/* View Switcher + Filter Toolbar */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Top View Switcher Tabs */}
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab('companies');
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${activeTab === 'companies'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
                }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Companies ({filteredCompanies.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('contacts');
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${activeTab === 'contacts'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
                }`}
            >
              <Users className="h-3.5 w-3.5" />
              Contacts ({filteredContacts.length})
            </button>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => {
                setShowArchived(e.target.checked);
                setPage(1);
              }}
              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
            />
            Show Archived
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder={
                activeTab === 'companies'
                  ? 'Search company, domain, industry, location...'
                  : 'Search contact name, email, phone, company...'
              }
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
            />
          </div>

          <select
            aria-label="Filter by Industry"
            value={industryFilter}
            onChange={(e) => {
              setIndustryFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 focus:bg-white"
          >
            <option value="all">All Industries</option>
            {industries.map((ind) => (
              <option key={ind} value={ind}>
                {ind}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Owner"
            value={effectiveOwnerFilter}
            onChange={(e) => {
              setOwnerFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 focus:bg-white"
          >
            <option value="all">Owners</option>
            {accessibleEmployees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.fullName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Companies Table */}
      {activeTab === 'companies' ? (
        filteredCompanies.length === 0 ? (
          <EmptyState
            title={`No ${showArchived ? 'archived' : 'active'} companies found`}
            description="Try adjusting your search or filter criteria."
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Company</th>
                    <th className="px-4 py-3">Industry & Location</th>
                    <th className="px-4 py-3">Primary Contact</th>
                    <th className="px-4 py-3">Open Pipeline</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Account Owner</th>
                    <th className="px-4 py-3">Updated</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedCompanies.map((company) => {
                    const primary = getPrimaryContact(company.id);
                    const dealStats = getCompanyDealStats(company.id);

                    return (
                      <tr
                        key={company.id}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-4 py-3.5">
                          <Link
                            href={`/customers/${company.id}`}
                            className="font-semibold text-indigo-700 hover:underline"
                          >
                            {company.companyName}
                          </Link>
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {company.website ?? 'No website'}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 text-slate-700">
                          <p className="font-medium">
                            {company.industry ?? '—'}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {company.location ?? 'India'}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 text-slate-700">
                          {primary ? (
                            <>
                              <p className="font-medium">{primary.fullName}</p>
                              <p className="text-[11px] text-slate-400">
                                {primary.email}
                              </p>
                            </>
                          ) : (
                            <span className="text-slate-400">No contacts</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-slate-900">
                            {formatCurrency(
                              dealStats.value,
                              workspace.currencyCode
                            )}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {dealStats.count} open{' '}
                            {dealStats.count === 1 ? 'deal' : 'deals'}
                          </p>
                        </td>

                        <td className="px-4 py-3.5">
                          <StatusBadge
                            status={company.isArchived ? 'Archived' : 'Active'}
                          />
                        </td>

                        <td className="px-4 py-3.5">
                          {canAssignCustomers && !company.isArchived ? (
                            <select
                              aria-label={`Assign ${company.companyName}`}
                              value={company.assignedEmployeeId ?? ''}
                              onChange={(e) =>
                                handleReassignCompanyOwner(
                                  company,
                                  e.target.value
                                )
                              }
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500"
                            >
                              <option value="">Unassigned</option>
                              {accessibleEmployees.map((emp) => (
                                <option key={emp.id} value={emp.id}>
                                  {emp.fullName}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-slate-700">
                              {getEmployeeName(company.assignedEmployeeId)}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-slate-500">
                          {formatRelativeTime(
                            company.updatedAt,
                            workspace.timeZone,
                            now
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Link
                              href={`/customers/${company.id}`}
                              title="Open Company 360°"
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-700"
                            >
                              <Eye className="h-4 w-4" />
                            </Link>

                            <PermissionGate module="Customers" action="Edit">
                              <button
                                type="button"
                                title="Edit Company"
                                onClick={() => {
                                  setEditingCompany(company);
                                  setCompanyModalOpen(true);
                                }}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-700"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                            </PermissionGate>

                            <PermissionGate module="Customers" action="Delete">
                              <button
                                type="button"
                                title={
                                  company.isArchived
                                    ? 'Restore Company'
                                    : 'Archive Company'
                                }
                                onClick={() =>
                                  setArchiveTarget({
                                    kind: 'company',
                                    id: company.id,
                                    name: company.companyName,
                                    isArchived: company.isArchived,
                                  })
                                }
                                className={`rounded-lg p-1.5 hover:bg-slate-100 ${company.isArchived
                                    ? 'text-emerald-600 hover:text-emerald-700'
                                    : 'text-amber-600 hover:text-amber-700'
                                  }`}
                              >
                                {company.isArchived ? (
                                  <RotateCcw className="h-4 w-4" />
                                ) : (
                                  <Archive className="h-4 w-4" />
                                )}
                              </button>
                            </PermissionGate>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              page={safePage}
              pageSize={pageSize}
              totalItems={filteredCompanies.length}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
            />
          </div>
        )
      ) : filteredContacts.length === 0 ? (
        <EmptyState
          title={`No ${showArchived ? 'archived' : 'active'} contacts found`}
          description="Try adjusting your search or filter criteria."
        />
      ) : (
        /* Contacts Directory Table */
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Contact Name</th>
                  <th className="px-4 py-3">Designation</th>
                  <th className="px-4 py-3">Email & Phone</th>
                  <th className="px-4 py-3">Linked Company</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedContacts.map((contact) => {
                  const comp = companies.find(
                    (c) => c.id === contact.companyId
                  );
                  return (
                    <tr
                      key={contact.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">
                            {contact.fullName}
                          </span>
                          {contact.isPrimary && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                              <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-500" />
                              Primary
                            </span>
                          )}
                          {contact.isArchived && (
                            <StatusBadge status="Archived" />
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-slate-600">
                        {contact.designation ?? 'Stakeholder'}
                      </td>

                      <td className="px-4 py-3.5 text-slate-600">
                        <p>{contact.email}</p>
                        <p className="text-[11px] text-slate-400">
                          {contact.phone}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        {comp ? (
                          <Link
                            href={`/customers/${comp.id}`}
                            className="font-semibold text-indigo-700 hover:underline"
                          >
                            {comp.companyName}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-slate-700">
                        {getEmployeeName(contact.assignedEmployeeId)}
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <PermissionGate module="Customers" action="Edit">
                            <button
                              type="button"
                              title="Edit Contact"
                              onClick={() => {
                                setEditingContact(contact);
                                setContactModalOpen(true);
                              }}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-700"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                          </PermissionGate>

                          <PermissionGate module="Customers" action="Delete">
                            <button
                              type="button"
                              title={
                                contact.isArchived
                                  ? 'Restore Contact'
                                  : 'Archive Contact'
                              }
                              onClick={() =>
                                setArchiveTarget({
                                  kind: 'contact',
                                  id: contact.id,
                                  name: contact.fullName,
                                  isArchived: contact.isArchived,
                                })
                              }
                              className={`rounded-lg p-1.5 hover:bg-slate-100 ${contact.isArchived
                                  ? 'text-emerald-600 hover:text-emerald-700'
                                  : 'text-amber-600 hover:text-amber-700'
                                }`}
                            >
                              {contact.isArchived ? (
                                <RotateCcw className="h-4 w-4" />
                              ) : (
                                <Archive className="h-4 w-4" />
                              )}
                            </button>
                          </PermissionGate>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            page={safePage}
            pageSize={pageSize}
            totalItems={filteredContacts.length}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        </div>
      )}

      {/* Company Create / Edit Modal */}
      {companyModalOpen && (
        <CompanyFormModal
          isOpen={companyModalOpen}
          onClose={() => {
            setCompanyModalOpen(false);
            setEditingCompany(null);
          }}
          initialCompany={editingCompany}
          assignableEmployees={accessibleEmployees}
          onSave={handleSaveCompany}
        />
      )}

      {/* Contact Create / Edit Modal */}
      {contactModalOpen && (
        <ContactFormModal
          isOpen={contactModalOpen}
          onClose={() => {
            setContactModalOpen(false);
            setEditingContact(null);
          }}
          initialContact={editingContact}
          companies={companies}
          assignableEmployees={accessibleEmployees}
          onSave={handleSaveContact}
        />
      )}

      {/* Soft Archive / Restore Modal */}
      {archiveTarget && (
        <ArchiveConfirmModal
          isOpen={Boolean(archiveTarget)}
          onClose={() => setArchiveTarget(null)}
          onConfirm={handleConfirmArchiveToggle}
          entityType={
            archiveTarget.kind === 'company' ? 'Company' : 'Contact'
          }
          entityName={archiveTarget.name}
          isCurrentlyArchived={archiveTarget.isArchived}
        />
      )}
    </div>
  );
}
