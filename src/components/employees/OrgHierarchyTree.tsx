'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronRight,
  Clock,
  Edit3,
  Eye,
  GitBranch,
  User,
} from 'lucide-react';
import { AuthAccount, Employee, ReportingHierarchy } from '@/types/crm';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { isActivationExpired } from '@/components/employees/employeeHelpers';

interface OrgHierarchyTreeProps {
  employees: Employee[];
  authAccounts: AuthAccount[];
  reportingHierarchy: ReportingHierarchy[];
  now: number | null;
  onViewDetails?: (employee: Employee) => void;
  canEdit?: boolean;
}

interface TreeNode {
  employee: Employee;
  authAccount: AuthAccount | null;
  children: TreeNode[];
}

export function OrgHierarchyTree({
  employees,
  authAccounts,
  reportingHierarchy,
  now,
  onViewDetails,
  canEdit = false,
}: OrgHierarchyTreeProps) {
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});

  const { roots } = useMemo(() => {
    const employeeMap = new Map<string, Employee>();
    for (const emp of employees) {
      employeeMap.set(emp.id, emp);
    }

    const authByEmpId = new Map<string, AuthAccount>();
    for (const acc of authAccounts) {
      authByEmpId.set(acc.employeeId, acc);
    }

    // Resolve supervisor per employee, preferring explicit reportingHierarchy edges
    const supervisorMap = new Map<string, string | undefined>();
    for (const emp of employees) {
      supervisorMap.set(emp.id, emp.supervisorEmployeeId);
    }
    for (const edge of reportingHierarchy) {
      if (employeeMap.has(edge.employeeId)) {
        supervisorMap.set(edge.employeeId, edge.supervisorEmployeeId);
      }
    }

    const childrenBySupervisor = new Map<string, Employee[]>();
    const rootEmployees: Employee[] = [];

    for (const emp of employees) {
      const supId = supervisorMap.get(emp.id);
      if (!supId || supId === emp.id || !employeeMap.has(supId)) {
        rootEmployees.push(emp);
      } else {
        const list = childrenBySupervisor.get(supId) ?? [];
        list.push(emp);
        childrenBySupervisor.set(supId, list);
      }
    }

    const sortEmployees = (list: Employee[]) =>
      [...list].sort((a, b) => a.fullName.localeCompare(b.fullName));

    // Cycle-protected recursive builder
    const buildNode = (emp: Employee, pathVisited: Set<string>): TreeNode => {
      const nextVisited = new Set(pathVisited);
      nextVisited.add(emp.id);

      const rawChildren = sortEmployees(childrenBySupervisor.get(emp.id) ?? []);
      const children: TreeNode[] = [];

      for (const child of rawChildren) {
        if (nextVisited.has(child.id)) {
          continue; // Cycle protection
        }
        children.push(buildNode(child, nextVisited));
      }

      return {
        employee: emp,
        authAccount: authByEmpId.get(emp.id) ?? null,
        children,
      };
    };

    const builtRoots = sortEmployees(rootEmployees).map((rootEmp) =>
      buildNode(rootEmp, new Set<string>())
    );

    return { roots: builtRoots };
  }, [employees, authAccounts, reportingHierarchy]);

  const toggleCollapse = (employeeId: string) => {
    setCollapsedIds((prev) => ({
      ...prev,
      [employeeId]: !prev[employeeId],
    }));
  };

  if (roots.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
        <GitBranch className="h-8 w-8 text-slate-400" />
        <p className="mt-2 text-sm font-semibold text-slate-700">
          No employees match the current filters
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Adjust your status filter or search query to view the reporting
          hierarchy.
        </p>
      </div>
    );
  }

  const renderNode = (node: TreeNode, depth: number, isLast: boolean) => {
    const { employee, authAccount, children } = node;
    const hasChildren = children.length > 0;
    const isCollapsed = Boolean(collapsedIds[employee.id]);
    const effectiveStatus = authAccount?.status ?? employee.accountStatus;
    const expired = isActivationExpired(authAccount, now);

    return (
      <div key={employee.id} className="relative">
        {/* Vertical & horizontal connector lines for subordinate nodes */}
        {depth > 0 && (
          <>
            <span
              aria-hidden="true"
              className={`absolute -left-5 top-0 w-px bg-slate-200 ${
                isLast ? 'h-7' : 'h-full'
              }`}
            />
            <span
              aria-hidden="true"
              className="absolute -left-5 top-7 h-px w-5 bg-slate-200"
            />
          </>
        )}

        <div
          className={`group mb-2.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white px-4 py-3 shadow-xs transition-colors hover:border-indigo-300 ${
            employee.isArchived
              ? 'border-slate-200 bg-slate-50/70 opacity-75'
              : 'border-slate-200'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            {hasChildren ? (
              <button
                type="button"
                onClick={() => toggleCollapse(employee.id)}
                aria-label={isCollapsed ? 'Expand team' : 'Collapse team'}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              >
                {isCollapsed ? (
                  <ChevronRight className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            ) : (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-50 text-slate-400">
                <User className="h-3.5 w-3.5" />
              </span>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/employees/${employee.id}`}
                  className="truncate text-sm font-semibold text-slate-900 hover:text-indigo-600"
                >
                  {employee.fullName}
                </Link>
                <StatusBadge status={effectiveStatus} />
                {expired && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
                    <Clock className="h-3 w-3" />
                    Invite Expired
                  </span>
                )}
                {employee.isArchived && <StatusBadge status="Archived" />}
              </div>

              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                <span>{employee.email}</span>
                {employee.designation && (
                  <>
                    <span className="text-slate-300">•</span>
                    <span className="font-medium text-slate-600">
                      {employee.designation}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      (Metadata)
                    </span>
                  </>
                )}
                {employee.department && (
                  <>
                    <span className="text-slate-300">•</span>
                    <span>{employee.department}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {hasChildren && (
              <span className="rounded-md bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-700">
                {children.length} direct{' '}
                {children.length === 1 ? 'report' : 'reports'}
              </span>
            )}
            {onViewDetails ? (
              <button
                type="button"
                onClick={() => onViewDetails(employee)}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
              >
                <Eye className="h-3 w-3" />
                Details
              </button>
            ) : (
              <Link
                href={`/employees/${employee.id}`}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
              >
                <Eye className="h-3 w-3" />
                Details
              </Link>
            )}
            {canEdit && (
              <Link
                href={`/employees/${employee.id}`}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Edit3 className="h-3 w-3" />
                Edit
              </Link>
            )}
          </div>
        </div>

        {hasChildren && !isCollapsed && (
          <div className="relative ml-8 pl-5">
            {children.map((child, idx) =>
              renderNode(child, depth + 1, idx === children.length - 1)
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-indigo-600" />
          <span>
            Interactive Reporting Hierarchy — click any employee to manage
            explicit permissions, auth status, or reporting line.
          </span>
        </div>
        <span className="font-medium text-slate-500">
          {employees.length}{' '}
          {employees.length === 1 ? 'employee' : 'employees'} shown
        </span>
      </div>

      <div className="space-y-1">
        {roots.map((root, idx) => renderNode(root, 0, idx === roots.length - 1))}
      </div>
    </div>
  );
}
