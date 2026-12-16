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
import { Button, StatusDot } from '@/components/ui';
import { EmptyState } from '@/components/shared/EmptyState';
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
      <EmptyState
        icon={GitBranch}
        title="No employees match the current filters"
        description="Adjust your status filter or search query to view the reporting hierarchy."
      />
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
              className={`absolute -left-5 top-0 w-px bg-[var(--border)] ${
                isLast ? 'h-7' : 'h-full'
              }`}
            />
            <span
              aria-hidden="true"
              className="absolute -left-5 top-7 h-px w-5 bg-[var(--border)]"
            />
          </>
        )}

        <div
          className={`group mb-2.5 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 transition-colors hover:border-[var(--border-strong)] ${
            employee.isArchived
              ? 'bg-[var(--surface-subtle)] opacity-75'
              : ''
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            {hasChildren ? (
              <button
                type="button"
                onClick={() => toggleCollapse(employee.id)}
                aria-label={isCollapsed ? 'Expand team' : 'Collapse team'}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {isCollapsed ? (
                  <ChevronRight className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            ) : (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] text-[var(--text-muted)]">
                <User className="h-3.5 w-3.5" />
              </span>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/employees/${employee.id}`}
                  className="truncate text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]"
                >
                  {employee.fullName}
                </Link>
                <StatusDot status={effectiveStatus} />
                {expired && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--status-lost)]">
                    <Clock className="h-3 w-3" />
                    Invite Expired
                  </span>
                )}
                {employee.isArchived && (
                  <StatusDot status="Archived" tone="muted" />
                )}
              </div>

              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-secondary)]">
                <span>{employee.email}</span>
                {employee.designation && (
                  <>
                    <span className="text-[var(--border-strong)]">•</span>
                    <span className="font-medium text-[var(--text-primary)]">
                      {employee.designation}
                    </span>
                  </>
                )}
                {employee.department && (
                  <>
                    <span className="text-[var(--border-strong)]">•</span>
                    <span>{employee.department}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {hasChildren && (
              <span className="rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] px-2 py-1 text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
                {children.length} direct{' '}
                {children.length === 1 ? 'report' : 'reports'}
              </span>
            )}
            {onViewDetails ? (
              <Button
                variant="secondary"
                size="sm"
                icon={<Eye className="h-3 w-3" />}
                onClick={() => onViewDetails(employee)}
              >
                Details
              </Button>
            ) : (
              <Link href={`/employees/${employee.id}`}>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Eye className="h-3 w-3" />}
                >
                  Details
                </Button>
              </Link>
            )}
            {canEdit && (
              <Link href={`/employees/${employee.id}`}>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Edit3 className="h-3 w-3" />}
                >
                  Edit
                </Button>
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
      <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2.5 text-xs text-[var(--text-secondary)]">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-[var(--accent)]" />
          <span>
            Interactive Reporting Hierarchy — click any employee to manage
            explicit permissions, auth status, or reporting line.
          </span>
        </div>
        <span className="font-medium tabular-nums text-[var(--text-muted)]">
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
