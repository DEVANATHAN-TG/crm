'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  Download,
  Edit3,
  Eye,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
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
  addLead,
  appendHistory,
  toggleArchiveLead,
  updateLead,
} from '@/store/slices/crmSlice';
import { HistoryRecord, Lead } from '@/types/crm';
import { formatRelativeTime } from '@/lib/formatters';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { PermissionGate } from '@/components/shared/PermissionGate';
import { ArchiveConfirmModal } from '@/components/shared/ArchiveConfirmModal';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import { LeadFormModal } from '@/components/leads/LeadFormModal';
import { getScopeVisibleEmployees } from '@/components/dashboard/dashboardFilters';

let leadHistorySeq = 1;
function createLeadHistoryRecord(
  entityId: string,
  actionType: string,
  performedBy: string,
  previousValue?: string,
  newValue?: string
): HistoryRecord {
  const id = `hist_lead_${leadHistorySeq++}`;
  return {
    id,
    entityType: 'Lead',
    entityId,
    actionType,
    previousValue,
    newValue,
    performedBy,
    createdAt: new Date().toISOString(),
  };
}

export default function LeadsListPage() {
  const dispatch = useAppDispatch();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const employees = useAppSelector((s) => s.employees.employees);
  const reportingHierarchy = useAppSelector(
    (s) => s.employees.reportingHierarchy
  );
  const leads = useAppSelector((s) => s.crm.leads);
  const histories = useAppSelector((s) => s.crm.histories);

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const canViewLeads = hasAction(permissions, 'Leads', 'View');
  const canAssignLeads = hasAction(permissions, 'Leads', 'Assign');
  const maxAllowedScope = getScope(permissions, 'Leads');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [showArchived, setShowArchived] = useState<boolean>(false);
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Lead | null>(null);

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

  // Filtered rows for table
  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      if (lead.isArchived !== showArchived) return false;
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Leads',
          ownerId: lead.createdBy,
          assignedToId: lead.assignedEmployeeId,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (statusFilter === 'Converted' && !lead.convertedAt) return false;
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'Converted' &&
        lead.leadStatus !== statusFilter
      ) {
        return false;
      }
      if (sourceFilter !== 'all' && lead.leadSource !== sourceFilter) {
        return false;
      }
      if (
        effectiveOwnerFilter !== 'all' &&
        lead.assignedEmployeeId !== effectiveOwnerFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${lead.fullName} ${lead.companyName ?? ''} ${lead.emailAddress
          } ${lead.serviceInterested}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    leads,
    showArchived,
    permissions,
    reportingHierarchy,
    employees,
    currentUser.id,
    statusFilter,
    sourceFilter,
    effectiveOwnerFilter,
    searchQuery,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredLeads.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedLeads = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredLeads.slice(start, start + pageSize);
  }, [filteredLeads, safePage, pageSize]);

  const getEmployeeName = (employeeId?: string) =>
    employees.find((e) => e.id === employeeId)?.fullName ?? 'Unassigned';

  const appendLeadHistory = (
    entityId: string,
    actionType: string,
    previousValue?: string,
    newValue?: string
  ) => {
    const record = createLeadHistoryRecord(
      entityId,
      actionType,
      currentUser.id,
      previousValue,
      newValue
    );
    dispatch(appendHistory(record));
  };

  const handleSaveLead = (saved: Lead) => {
    const existing = leads.find((l) => l.id === saved.id);
    if (existing) {
      dispatch(updateLead(saved));
      appendLeadHistory(
        saved.id,
        'Lead Updated',
        `Status: ${existing.leadStatus} | Service: ${existing.serviceInterested}`,
        `Status: ${saved.leadStatus} | Service: ${saved.serviceInterested}`
      );
    } else {
      dispatch(addLead(saved));
      appendLeadHistory(
        saved.id,
        'Lead Created',
        undefined,
        `Status: ${saved.leadStatus} | Source: ${saved.leadSource}`
      );
    }
  };

  const handleReassignOwner = (lead: Lead, newOwnerId: string) => {
    const prevOwner = getEmployeeName(lead.assignedEmployeeId);
    const nextOwner = getEmployeeName(newOwnerId || undefined);
    dispatch(
      updateLead({
        ...lead,
        assignedEmployeeId: newOwnerId || undefined,
        updatedAt: new Date().toISOString(),
      })
    );
    appendLeadHistory(lead.id, 'Owner Reassigned', prevOwner, nextOwner);
  };

  const handleConfirmArchiveToggle = () => {
    if (!archiveTarget) return;
    const nextArchived = !archiveTarget.isArchived;
    dispatch(toggleArchiveLead(archiveTarget.id));
    appendLeadHistory(
      archiveTarget.id,
      nextArchived ? 'Lead Soft-Archived' : 'Lead Restored',
      `isArchived: ${archiveTarget.isArchived}`,
      `isArchived: ${nextArchived}`
    );
    setArchiveTarget(null);
  };

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Full Name',
      'Email',
      'Phone',
      'Company',
      'Service Interested',
      'Source',
      'Status',
      'Owner',
      'Archived',
      'Updated At',
    ];
    const rows = filteredLeads.map((l) => [
      l.id,
      l.fullName,
      l.emailAddress,
      l.phoneNumber ?? '',
      l.companyName ?? '',
      l.serviceInterested,
      l.leadSource,
      l.convertedAt ? `${l.leadStatus} (Converted)` : l.leadStatus,
      getEmployeeName(l.assignedEmployeeId),
      String(l.isArchived),
      l.updatedAt,
    ]);
    const csv = [headers, ...rows]
      .map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${workspace.slug}-leads-export.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (!canViewLeads) {
    return (
      <div className="mx-auto mt-12 max-w-lg rounded-xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">Access Restricted</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          You do not have <span className="font-semibold">Leads: View</span>{' '}
          permission in {workspace.companyName}.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Leads Management
          </h1>
          <p className="text-sm text-slate-500">
            Capture, qualify, and convert IT service inquiries ·{' '}
            <span className="font-medium text-slate-700">
              {histories.filter((h) => h.entityType === 'Lead').length}
            </span>{' '}
            append-only history events logged
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PermissionGate module="Leads" action="Export">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </PermissionGate>

          <PermissionGate module="Leads" action="Create">
            <button
              type="button"
              onClick={() => {
                setEditingLead(null);
                setFormModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              New Lead
            </button>
          </PermissionGate>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, company, email, service..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
            />
          </div>

          <select
            aria-label="Filter by Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 focus:bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="New">New</option>
            <option value="Contacted">Contacted</option>
            <option value="Qualified">Qualified</option>
            <option value="Proposal Sent">Proposal Sent</option>
            <option value="Negotiation">Negotiation</option>
            <option value="Won">Won</option>
            <option value="Lost">Lost</option>
            <option value="Converted">Converted Only</option>
          </select>

          <select
            aria-label="Filter by Source"
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 focus:bg-white"
          >
            <option value="all">All Sources</option>
            {workspace.leadSources.map((src) => (
              <option key={src} value={src}>
                {src}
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

        <div className="flex items-center justify-between pt-1">
          <p className="text-xs text-slate-500">
            Showing <span className="font-semibold text-slate-800">{filteredLeads.length}</span>{' '}
            {showArchived ? 'archived' : 'active'} leads
          </p>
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
            Show Archived Leads
          </label>
        </div>
      </div>

      {/* Leads Table */}
      {filteredLeads.length === 0 ? (
        <EmptyState
          title={`No ${showArchived ? 'archived' : 'active'} leads found`}
          description="Try adjusting your search or filter criteria."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Lead & Company</th>
                  <th className="px-4 py-3">Contact Info</th>
                  <th className="px-4 py-3">Service Interested</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Assigned Owner</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedLeads.map((lead) => (
                  <tr
                    key={lead.id}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="px-4 py-3.5">
                      <Link
                        href={`/leads/${lead.id}`}
                        className="font-semibold text-indigo-700 hover:underline"
                      >
                        {lead.fullName}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {lead.companyName ?? 'Individual'} · {lead.leadSource}
                      </p>
                    </td>

                    <td className="px-4 py-3.5 text-slate-600">
                      <p>{lead.emailAddress}</p>
                      <p className="text-[11px] text-slate-400">
                        {lead.phoneNumber ?? '—'}
                      </p>
                    </td>

                    <td className="max-w-[200px] px-4 py-3.5 font-medium text-slate-700">
                      <span className="line-clamp-2">
                        {lead.serviceInterested}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={lead.leadStatus} />
                        {lead.convertedAt && (
                          <StatusBadge status="Converted" tone="emerald" />
                        )}
                        {lead.isArchived && <StatusBadge status="Archived" />}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      {canAssignLeads && !lead.isArchived ? (
                        <select
                          aria-label={`Assign ${lead.fullName}`}
                          value={lead.assignedEmployeeId ?? ''}
                          onChange={(e) =>
                            handleReassignOwner(lead, e.target.value)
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
                          {getEmployeeName(lead.assignedEmployeeId)}
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-slate-500">
                      {formatRelativeTime(
                        lead.updatedAt,
                        workspace.timeZone,
                        now
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Link
                          href={`/leads/${lead.id}`}
                          title="View Lead 360°"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-700"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>

                        <PermissionGate module="Leads" action="Edit">
                          <button
                            type="button"
                            title="Edit Lead"
                            onClick={() => {
                              setEditingLead(lead);
                              setFormModalOpen(true);
                            }}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-700"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                        </PermissionGate>

                        <PermissionGate module="Leads" action="Delete">
                          <button
                            type="button"
                            title={
                              lead.isArchived ? 'Restore Lead' : 'Archive Lead'
                            }
                            onClick={() => setArchiveTarget(lead)}
                            className={`rounded-lg p-1.5 hover:bg-slate-100 ${lead.isArchived
                                ? 'text-emerald-600 hover:text-emerald-700'
                                : 'text-amber-600 hover:text-amber-700'
                              }`}
                          >
                            {lead.isArchived ? (
                              <RotateCcw className="h-4 w-4" />
                            ) : (
                              <Archive className="h-4 w-4" />
                            )}
                          </button>
                        </PermissionGate>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={safePage}
            pageSize={pageSize}
            totalItems={filteredLeads.length}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        </div>
      )}

      {/* Create / Edit Modal */}
      {formModalOpen && (
        <LeadFormModal
          isOpen={formModalOpen}
          onClose={() => {
            setFormModalOpen(false);
            setEditingLead(null);
          }}
          initialLead={editingLead}
          assignableEmployees={accessibleEmployees}
          onSave={handleSaveLead}
        />
      )}

      {/* Soft Archive / Restore Modal */}
      {archiveTarget && (
        <ArchiveConfirmModal
          isOpen={Boolean(archiveTarget)}
          onClose={() => setArchiveTarget(null)}
          onConfirm={handleConfirmArchiveToggle}
          entityType="Lead"
          entityName={archiveTarget.fullName}
          isCurrentlyArchived={archiveTarget.isArchived}
        />
      )}
    </div>
  );
}
