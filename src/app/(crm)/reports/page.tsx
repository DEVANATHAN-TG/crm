'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Filter,
  RotateCcw,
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
import { appendAuditLog } from '@/store/slices/crmSlice';
import { LeadStatus } from '@/types/crm';
import { formatCurrency, formatDate, isTaskOverdue } from '@/lib/formatters';
import { getScopeVisibleEmployees } from '@/components/dashboard/dashboardFilters';
import {
  buildEmployeeLeaderboard,
  buildLeadSourceData,
  matchesReportDateRange,
  REPORT_CATEGORY_OPTIONS,
  ReportCategory,
} from '@/components/reports/reportHelpers';
import {
  exportReportToPdf,
  exportReportToXlsx,
} from '@/components/reports/reportExport';
import { ReportChartSection } from '@/components/reports/ReportChartSection';

const LEAD_STATUSES: LeadStatus[] = [
  'New',
  'Contacted',
  'Qualified',
  'Proposal Sent',
  'Negotiation',
  'Won',
  'Lost',
];

function toLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function ReportsPage() {
  const dispatch = useAppDispatch();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const employees = useAppSelector((s) => s.employees.employees);
  const reportingHierarchy = useAppSelector(
    (s) => s.employees.reportingHierarchy
  );
  const leads = useAppSelector((s) => s.crm.leads);
  const deals = useAppSelector((s) => s.crm.deals);
  const companies = useAppSelector((s) => s.crm.companies);
  const contacts = useAppSelector((s) => s.crm.contacts);
  const tasks = useAppSelector((s) => s.crm.tasks);
  const interactions = useAppSelector((s) => s.crm.interactions);
  const pipelines = useAppSelector((s) => s.crm.pipelines);

  const [now, setNow] = useState<number | null>(null);
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const current = new Date();
      setNow(current.getTime());
      const monthStart = new Date(current.getFullYear(), current.getMonth(), 1);
      setDateFrom(toLocalYmd(monthStart));
      setDateTo(toLocalYmd(current));
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const canViewReports = hasAction(permissions, 'Reports', 'View');
  const canExportReports = hasAction(permissions, 'Reports', 'Export');
  const grantedScope = getScope(permissions, 'Reports');
  const currencyCode = workspace.currencyCode || 'INR';

  // Form / Controls: Report Filters & Export Controls
  const [reportType, setReportType] = useState<ReportCategory>('Leads');
  const [employeeId, setEmployeeId] = useState<string>('all');
  const [leadSourceFilter, setLeadSourceFilter] = useState<string>('all');
  const [leadStatusFilter, setLeadStatusFilter] = useState<string>('all');
  const [dealStageId, setDealStageId] = useState<string>('all');
  const [serviceProductFilter, setServiceProductFilter] =
    useState<string>('all');
  const [exportFormat, setExportFormat] = useState<'XLSX' | 'PDF'>('XLSX');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const dateValidationError =
    Boolean(dateFrom && dateTo && dateFrom > dateTo)
      ? 'Date From must not exceed Date To.'
      : null;

  const directReportIds = useMemo(
    () => getDirectReportIds(currentUser.id, reportingHierarchy, employees),
    [currentUser.id, reportingHierarchy, employees]
  );

  const subordinateIds = useMemo(
    () => getSubordinateIds(currentUser.id, reportingHierarchy, employees),
    [currentUser.id, reportingHierarchy, employees]
  );

  const accessibleEmployees = useMemo(
    () =>
      getScopeVisibleEmployees(
        employees,
        grantedScope,
        currentUser.id,
        directReportIds,
        subordinateIds
      ),
    [employees, grantedScope, currentUser.id, directReportIds, subordinateIds]
  );

  const effectiveEmployeeId = useMemo(() => {
    if (employeeId === 'all') return 'all';
    return accessibleEmployees.some((e) => e.id === employeeId)
      ? employeeId
      : 'all';
  }, [employeeId, accessibleEmployees]);

  const activeStages = useMemo(() => {
    return pipelines
      .filter((p) => !p.isArchived)
      .flatMap((p) =>
        p.stages
          .filter((s) => !s.isArchived)
          .sort((a, b) => a.stageOrder - b.stageOrder)
          .map((s) => ({
            id: s.id,
            label: `${p.pipelineName} · ${s.stageName}`,
            stageName: s.stageName,
          }))
      );
  }, [pipelines]);

  const leadSourceOptions = useMemo(() => {
    const set = new Set<string>(workspace.leadSources ?? []);
    leads.forEach((l) => {
      if (l.leadSource) set.add(l.leadSource);
    });
    return Array.from(set).sort();
  }, [workspace.leadSources, leads]);

  const serviceProductOptions = useMemo(() => {
    const set = new Set<string>();
    leads.forEach((l) => {
      if (l.serviceInterested) set.add(l.serviceInterested);
    });
    deals.forEach((d) => {
      if (d.serviceProduct) set.add(d.serviceProduct);
    });
    return Array.from(set).sort();
  }, [leads, deals]);

  const employeeNameById = useMemo(() => {
    const map = new Map<string, string>();
    employees.forEach((e) => map.set(e.id, e.fullName));
    return map;
  }, [employees]);

  const companyNameById = useMemo(() => {
    const map = new Map<string, string>();
    companies.forEach((c) => map.set(c.id, c.companyName));
    return map;
  }, [companies]);

  const stageNameById = useMemo(() => {
    const map = new Map<string, string>();
    pipelines.forEach((p) =>
      p.stages.forEach((s) => map.set(s.id, s.stageName))
    );
    return map;
  }, [pipelines]);

  const pipelineNameById = useMemo(() => {
    const map = new Map<string, string>();
    pipelines.forEach((p) => map.set(p.id, p.pipelineName));
    return map;
  }, [pipelines]);

  const activeCustomRange = useMemo(
    () =>
      dateValidationError
        ? undefined
        : { startDate: dateFrom, endDate: dateTo },
    [dateValidationError, dateFrom, dateTo]
  );

  // Scoped & Filtered Collections
  const filteredLeads = useMemo(() => {
    if (dateValidationError) return [];
    return leads.filter((lead) => {
      if (lead.isArchived) return false;
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Reports',
          ownerId: lead.createdBy,
          assignedToId: lead.assignedEmployeeId,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (
        !matchesReportDateRange(
          lead.createdAt,
          dateFrom || dateTo ? 'custom' : 'all',
          now,
          activeCustomRange
        )
      ) {
        return false;
      }
      if (
        effectiveEmployeeId !== 'all' &&
        lead.assignedEmployeeId !== effectiveEmployeeId &&
        lead.createdBy !== effectiveEmployeeId
      ) {
        return false;
      }
      if (
        leadSourceFilter !== 'all' &&
        lead.leadSource !== leadSourceFilter
      ) {
        return false;
      }
      if (
        leadStatusFilter !== 'all' &&
        lead.leadStatus !== leadStatusFilter
      ) {
        return false;
      }
      if (
        serviceProductFilter !== 'all' &&
        lead.serviceInterested !== serviceProductFilter
      ) {
        return false;
      }
      return true;
    });
  }, [
    dateValidationError,
    leads,
    permissions,
    currentUser.id,
    reportingHierarchy,
    employees,
    dateFrom,
    dateTo,
    now,
    activeCustomRange,
    effectiveEmployeeId,
    leadSourceFilter,
    leadStatusFilter,
    serviceProductFilter,
  ]);

  const filteredCustomers = useMemo(() => {
    if (dateValidationError) return [];
    return companies.filter((company) => {
      if (company.isArchived) return false;
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Reports',
          ownerId: company.createdBy,
          assignedToId: company.assignedEmployeeId,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (
        !matchesReportDateRange(
          company.createdAt,
          dateFrom || dateTo ? 'custom' : 'all',
          now,
          activeCustomRange
        )
      ) {
        return false;
      }
      if (
        effectiveEmployeeId !== 'all' &&
        company.assignedEmployeeId !== effectiveEmployeeId &&
        company.createdBy !== effectiveEmployeeId
      ) {
        return false;
      }
      return true;
    });
  }, [
    dateValidationError,
    companies,
    permissions,
    currentUser.id,
    reportingHierarchy,
    employees,
    dateFrom,
    dateTo,
    now,
    activeCustomRange,
    effectiveEmployeeId,
  ]);

  const filteredSales = useMemo(() => {
    if (dateValidationError) return [];
    return deals.filter((deal) => {
      if (deal.isArchived) return false;
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Reports',
          ownerId: deal.assignedEmployeeId,
          assignedToId: deal.assignedEmployeeId,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (
        !matchesReportDateRange(
          deal.createdAt,
          dateFrom || dateTo ? 'custom' : 'all',
          now,
          activeCustomRange
        )
      ) {
        return false;
      }
      if (
        effectiveEmployeeId !== 'all' &&
        deal.assignedEmployeeId !== effectiveEmployeeId
      ) {
        return false;
      }
      if (dealStageId !== 'all' && deal.dealStageId !== dealStageId) {
        return false;
      }
      if (
        serviceProductFilter !== 'all' &&
        deal.serviceProduct !== serviceProductFilter
      ) {
        return false;
      }
      return true;
    });
  }, [
    dateValidationError,
    deals,
    permissions,
    currentUser.id,
    reportingHierarchy,
    employees,
    dateFrom,
    dateTo,
    now,
    activeCustomRange,
    effectiveEmployeeId,
    dealStageId,
    serviceProductFilter,
  ]);

  const filteredFollowUps = useMemo(() => {
    if (dateValidationError) return [];
    return tasks.filter((task) => {
      if (task.isArchived) return false;
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Reports',
          ownerId: task.assignedEmployeeId,
          assignedToId: task.assignedEmployeeId,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (
        !matchesReportDateRange(
          task.dueAt,
          dateFrom || dateTo ? 'custom' : 'all',
          now,
          activeCustomRange
        )
      ) {
        return false;
      }
      if (
        effectiveEmployeeId !== 'all' &&
        task.assignedEmployeeId !== effectiveEmployeeId
      ) {
        return false;
      }
      return true;
    });
  }, [
    dateValidationError,
    tasks,
    permissions,
    currentUser.id,
    reportingHierarchy,
    employees,
    dateFrom,
    dateTo,
    now,
    activeCustomRange,
    effectiveEmployeeId,
  ]);

  const employeeLeaderboard = useMemo(() => {
    const targetEmployees =
      effectiveEmployeeId === 'all'
        ? accessibleEmployees
        : accessibleEmployees.filter((e) => e.id === effectiveEmployeeId);
    return buildEmployeeLeaderboard(
      targetEmployees,
      filteredLeads,
      filteredSales,
      filteredFollowUps,
      interactions,
      now
    );
  }, [
    accessibleEmployees,
    effectiveEmployeeId,
    filteredLeads,
    filteredSales,
    filteredFollowUps,
    interactions,
    now,
  ]);

  const leadConversionRows = useMemo(
    () => buildLeadSourceData(filteredLeads, filteredSales),
    [filteredLeads, filteredSales]
  );

  // Build unified Report Results (headers + rows) for Display & Export
  const reportTable = useMemo((): {
    title: string;
    headers: string[];
    rows: Array<Array<string | number>>;
  } => {
    switch (reportType) {
      case 'Leads':
        return {
          title: 'Leads Report',
          headers: [
            'Lead Name',
            'Company',
            'Source',
            'Status',
            'Service Interested',
            'Assigned To',
            'Created Date',
          ],
          rows: filteredLeads.map((l) => [
            l.fullName,
            l.companyName ?? '—',
            l.leadSource,
            l.leadStatus,
            l.serviceInterested,
            l.assignedEmployeeId
              ? employeeNameById.get(l.assignedEmployeeId) ?? 'Unassigned'
              : 'Unassigned',
            formatDate(l.createdAt, workspace.timeZone),
          ]),
        };

      case 'Customers':
        return {
          title: 'Customers Report',
          headers: [
            'Company Name',
            'Industry',
            'Location',
            'Primary Contact',
            'Total Deals',
            'Won Revenue',
            'Assigned To',
            'Created Date',
          ],
          rows: filteredCustomers.map((c) => {
            const primaryContact = contacts.find(
              (ct) => ct.companyId === c.id && !ct.isArchived
            );
            const companyDeals = filteredSales.filter(
              (d) => d.companyId === c.id
            );
            const wonRev = companyDeals
              .filter((d) => d.closureStatus === 'Won')
              .reduce((sum, d) => sum + d.dealValue, 0);
            return [
              c.companyName,
              c.industry ?? '—',
              c.location ?? '—',
              primaryContact?.fullName ?? '—',
              companyDeals.length,
              formatCurrency(wonRev, currencyCode),
              c.assignedEmployeeId
                ? employeeNameById.get(c.assignedEmployeeId) ?? 'Unassigned'
                : 'Unassigned',
              formatDate(c.createdAt, workspace.timeZone),
            ];
          }),
        };

      case 'Sales':
        return {
          title: 'Sales Report',
          headers: [
            'Deal Name',
            'Company',
            'Pipeline',
            'Deal Stage',
            'Service / Product',
            'Deal Value',
            'Status',
            'Assigned To',
            'Expected Close',
          ],
          rows: filteredSales.map((d) => [
            d.dealName,
            companyNameById.get(d.companyId) ?? '—',
            pipelineNameById.get(d.pipelineId) ?? '—',
            stageNameById.get(d.dealStageId) ?? '—',
            d.serviceProduct,
            formatCurrency(d.dealValue, currencyCode),
            d.closureStatus,
            d.assignedEmployeeId
              ? employeeNameById.get(d.assignedEmployeeId) ?? 'Unassigned'
              : 'Unassigned',
            formatDate(d.expectedClosingDate, workspace.timeZone),
          ]),
        };

      case 'EmployeePerformance':
        return {
          title: 'Employee Performance Report',
          headers: [
            'Employee',
            'Role',
            'Leads Handled',
            'Open Deals',
            'Open Pipeline',
            'Won Deals',
            'Won Revenue',
            'Lost Deals',
            'Win Rate %',
          ],
          rows: employeeLeaderboard.map((row) => [
            row.fullName,
            row.designation || '—',
            row.leadsHandled,
            row.openDealsCount,
            formatCurrency(row.openPipelineValue, currencyCode),
            row.wonDealsCount,
            formatCurrency(row.wonRevenue, currencyCode),
            row.lostDealsCount,
            `${row.winRatePct}%`,
          ]),
        };

      case 'LeadConversion':
        return {
          title: 'Lead Conversion Report',
          headers: [
            'Lead Source',
            'Total Leads',
            'Qualified',
            'Converted',
            'Conversion Rate',
            'Won Revenue',
          ],
          rows: leadConversionRows.map((row) => [
            row.source,
            row.totalLeads,
            row.qualifiedCount,
            row.convertedCount,
            `${row.conversionPct}%`,
            formatCurrency(row.wonRevenue, currencyCode),
          ]),
        };

      case 'FollowUps':
        return {
          title: 'Follow-Ups & Tasks Report',
          headers: [
            'Subject',
            'Type',
            'Priority',
            'Status',
            'Due Date',
            'Assigned To',
          ],
          rows: filteredFollowUps.map((t) => [
            t.taskTitle,
            t.taskType,
            t.priority,
            isTaskOverdue(t.dueAt, t.status, now) ? `${t.status} (Overdue)` : t.status,
            formatDate(t.dueAt, workspace.timeZone),
            employeeNameById.get(t.assignedEmployeeId) ?? 'Unassigned',
          ]),
        };
    }
  }, [
    reportType,
    filteredLeads,
    filteredCustomers,
    filteredSales,
    employeeLeaderboard,
    leadConversionRows,
    filteredFollowUps,
    contacts,
    employeeNameById,
    companyNameById,
    pipelineNameById,
    stageNameById,
    workspace.timeZone,
    currencyCode,
    now,
  ]);

  const handleResetFilters = () => {
    const current = now != null ? new Date(now) : new Date();
    const monthStart = new Date(current.getFullYear(), current.getMonth(), 1);
    setDateFrom(toLocalYmd(monthStart));
    setDateTo(toLocalYmd(current));
    setEmployeeId('all');
    setLeadSourceFilter('all');
    setLeadStatusFilter('all');
    setDealStageId('all');
    setServiceProductFilter('all');
  };

  const handleExport = () => {
    if (!canExportReports || dateValidationError) return;

    const stamp = dateTo || 'report';
    const filename = `${reportType.toLowerCase()}-report-${stamp}`;
    const subtitle = `${workspace.companyName} · Period: ${dateFrom || 'Start'} to ${dateTo || 'Today'} · Generated by ${currentUser.fullName}`;

    if (exportFormat === 'XLSX') {
      exportReportToXlsx(filename, reportTable.headers, reportTable.rows);
    } else {
      exportReportToPdf(
        reportTable.title,
        subtitle,
        reportTable.headers,
        reportTable.rows
      );
    }

    dispatch(
      appendAuditLog({
        id: `audit_rep_${Date.now()}`,
        actorId: currentUser.id,
        action: `Reports.Export (${exportFormat})`,
        targetCollection: 'reports',
        targetId: reportType,
        newValue: `Exported ${reportType} as ${exportFormat} (${reportTable.rows.length} rows)`,
        createdAt: new Date().toISOString(),
      })
    );

    setExportNotice(
      `Exported ${reportTable.title} as ${exportFormat} (${reportTable.rows.length} rows).`
    );
  };

  const showLeadFilters =
    reportType === 'Leads' || reportType === 'LeadConversion';
  const showDealStageFilter = reportType === 'Sales';
  const showServiceProductFilter =
    reportType === 'Leads' ||
    reportType === 'LeadConversion' ||
    reportType === 'Sales';

  const handleReportTypeChange = (nextType: ReportCategory) => {
    setReportType(nextType);
    setLeadSourceFilter('all');
    setLeadStatusFilter('all');
    setDealStageId('all');
    setServiceProductFilter('all');
  };

  if (!canViewReports) {
    return (
      <div className="mx-auto mt-12 max-w-lg rounded-xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">Access Restricted</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          You do not have <span className="font-semibold">Reports: View</span>{' '}
          permission in {workspace.companyName}. Contact your Workspace Owner to
          request access.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Reports &amp; Analysis
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Generates live, permission-scoped reports across six CRM reporting
            categories.
          </p>
        </div>

        {canExportReports && (
          <div className="flex items-center gap-2">
            <select
              aria-label="Export Format"
              value={exportFormat}
              onChange={(e) =>
                setExportFormat(e.target.value as 'XLSX' | 'PDF')
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs outline-none focus:border-indigo-500"
            >
              <option value="XLSX">XLSX</option>
              <option value="PDF">PDF</option>
            </select>
            <button
              type="button"
              onClick={handleExport}
              disabled={Boolean(dateValidationError)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export {exportFormat}
            </button>
          </div>
        )}
      </div>

      {exportNotice && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{exportNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            className="font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Report Filters & Export Controls */}
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <Filter className="h-3.5 w-3.5" />
            Report Filters
          </span>
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <RotateCcw className="h-3 w-3" />
            Reset Filters
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* 1. Report Type (Required) */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Report Type <span className="text-rose-500">*</span>
            </label>
            <select
              aria-label="Report Type"
              value={reportType}
              onChange={(e) =>
                handleReportTypeChange(e.target.value as ReportCategory)
              }
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
            >
              {REPORT_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Date From (Optional) */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Date From
            </label>
            <input
              type="date"
              aria-label="Date From"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
            />
          </div>

          {/* 2. Date To (Optional) */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Date To
            </label>
            <input
              type="date"
              aria-label="Date To"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
            />
          </div>

          {/* 3. Employee (Optional) */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Employee
            </label>
            <select
              aria-label="Employee"
              value={effectiveEmployeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
            >
              <option value="all">
                All Permitted ({accessibleEmployees.length})
              </option>
              {accessibleEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName}
                </option>
              ))}
            </select>
          </div>

          {/* 4. Lead Source & Lead Status (Leads & LeadConversion only) */}
          {showLeadFilters && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Lead Source
                </label>
                <select
                  aria-label="Lead Source"
                  value={leadSourceFilter}
                  onChange={(e) => setLeadSourceFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
                >
                  <option value="all">All Lead Sources</option>
                  {leadSourceOptions.map((src) => (
                    <option key={src} value={src}>
                      {src}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Lead Status
                </label>
                <select
                  aria-label="Lead Status"
                  value={leadStatusFilter}
                  onChange={(e) => setLeadStatusFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
                >
                  <option value="all">All Lead Statuses</option>
                  {LEAD_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {/* 5. Deal Stage (Sales only) */}
          {showDealStageFilter && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Deal Stage
              </label>
              <select
                aria-label="Deal Stage"
                value={dealStageId}
                onChange={(e) => setDealStageId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
              >
                <option value="all">All Active Deal Stages</option>
                {activeStages.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* 6. Service / Product (Leads, LeadConversion & Sales) */}
          {showServiceProductFilter && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Service / Product
              </label>
              <select
                aria-label="Service / Product"
                value={serviceProductFilter}
                onChange={(e) => setServiceProductFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
              >
                <option value="all">All Services / Products</option>
                {serviceProductOptions.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {dateValidationError && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{dateValidationError}</span>
          </div>
        )}
      </div>

      {/* Context-Aware Charts for Selected Report Type */}
      {!dateValidationError && (
        <ReportChartSection
          reportType={reportType}
          currencyCode={currencyCode}
          leads={filteredLeads}
          customers={filteredCustomers}
          deals={filteredSales}
          pipelines={pipelines}
          followUps={filteredFollowUps}
          employeeLeaderboard={employeeLeaderboard}
          leadConversionRows={leadConversionRows}
        />
      )}

      {/* 8. Report Results (System Display) */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              {reportTable.title}
            </h2>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
            {reportTable.rows.length}{' '}
            {reportTable.rows.length === 1 ? 'record' : 'records'}
          </span>
        </div>

        <div className="overflow-x-auto">
          {reportTable.rows.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-slate-500">
              {dateValidationError
                ? 'Fix the date range to view report results.'
                : 'No records match the selected report filters.'}
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/90 text-slate-500">
                <tr>
                  {reportTable.headers.map((header) => (
                    <th key={header} className="whitespace-nowrap px-5 py-3 font-semibold">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportTable.rows.map((row, rowIdx) => (
                  <tr key={rowIdx} className="hover:bg-slate-50/70">
                    {row.map((cell, cellIdx) => (
                      <td
                        key={cellIdx}
                        className={`whitespace-nowrap px-5 py-3 ${
                          cellIdx === 0
                            ? 'font-medium text-slate-900'
                            : 'text-slate-600'
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
