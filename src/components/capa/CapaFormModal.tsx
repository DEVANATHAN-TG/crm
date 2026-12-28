'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import {
  capaApi,
  CapaDto,
  SupportIssueCategory,
  SupportIssueDto,
  SupportIssueSeverity,
} from '@/lib/api/capa';
import { extractErrorMessage } from '@/hooks/useMutationFeedback';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import { Modal } from '@/components/shared/Modal';
import { Button, Input, Select } from '@/components/ui';
import { DEFAULT_SERVICE_TYPES, ISSUE_CATEGORIES } from './capaHelpers';

export interface CapaFormModalProps {
  open: boolean;
  preselectedIssues?: SupportIssueDto[];
  onClose: () => void;
  onCreated: (capa: CapaDto) => void;
}

export function CapaFormModal({
  open,
  preselectedIssues = [],
  onClose,
  onCreated,
}: CapaFormModalProps) {
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);
  const canAssign = hasAction(permissions, 'Capa', 'Assign');
  const { employees: employeeOptions } = useEmployeeOptions();

  const serviceTypes = useMemo(
    () =>
      workspace.serviceTypes && workspace.serviceTypes.length > 0
        ? workspace.serviceTypes
        : DEFAULT_SERVICE_TYPES,
    [workspace.serviceTypes]
  );

  const [title, setTitle] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [category, setCategory] = useState<SupportIssueCategory>('HostingServer');
  const [problemStatement, setProblemStatement] = useState('');
  const [severity, setSeverity] = useState<SupportIssueSeverity>('High');
  const [ownerEmployeeId, setOwnerEmployeeId] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [availableIssues, setAvailableIssues] = useState<SupportIssueDto[]>([]);
  const [selectedIssueIds, setSelectedIssueIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => {
      const firstIssue = preselectedIssues[0];
      setTitle(firstIssue ? `CAPA: ${firstIssue.title}` : '');
      setServiceType(firstIssue?.serviceType ?? serviceTypes[0] ?? 'Website Development');
      setCategory(firstIssue?.category ?? 'HostingServer');
      setProblemStatement(firstIssue?.description ?? '');
      setSeverity(firstIssue?.severity ?? 'High');
      setOwnerEmployeeId('');
      setTargetDate('');
      setSelectedIssueIds(preselectedIssues.map((i) => i.id));
      setError(null);
    });
    return () => cancelAnimationFrame(id);
  }, [open, preselectedIssues, serviceTypes]);

  // Load unlinked issues across ALL clients matching the chosen category
  useEffect(() => {
    if (!open || !category) return;
    let active = true;
    capaApi
      .listIssues({
        page: 1,
        limit: 50,
        requestType: 'Issue',
        category,
        hasCapa: false,
        isArchived: false,
      })
      .then((res) => {
        if (!active) return;
        setAvailableIssues(res.data ?? []);
      })
      .catch(() => {
        if (active) setAvailableIssues([]);
      });
    return () => {
      active = false;
    };
  }, [open, category]);

  const toggleIssue = (issueId: string) => {
    setSelectedIssueIds((prev) =>
      prev.includes(issueId)
        ? prev.filter((id) => id !== issueId)
        : [...prev, issueId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !serviceType || !problemStatement.trim()) {
      setError('Title, service type, and problem statement are required.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await capaApi.createCapa({
        title: title.trim(),
        serviceType,
        category,
        problemStatement: problemStatement.trim(),
        severity,
        ownerEmployeeId: canAssign && ownerEmployeeId ? ownerEmployeeId : undefined,
        targetDate: targetDate || null,
        issueIds: selectedIssueIds.length > 0 ? selectedIssueIds : undefined,
      });
      onCreated(created);
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to create CAPA.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      ariaLabel="Create CAPA"
      maxWidthClassName="max-w-xl"
      isSubmitting={submitting}
    >
      <div className="border-b border-[var(--border)] px-5 py-3">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          Create CAPA
        </h2>
      </div>
      <div className="max-h-[80vh] overflow-y-auto">
        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <Input
            id="capa-title"
            name="title"
            label="CAPA Title"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Shared hosting server outage affecting multiple clients"
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              id="capa-service-type"
              name="serviceType"
              label="Service Type"
              required
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value)}
            >
              {serviceTypes.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </Select>

            <Select
              id="capa-category"
              name="category"
              label="Category"
              required
              value={category}
              disabled={preselectedIssues.length > 0}
              onChange={(e) => {
                setCategory(e.target.value as SupportIssueCategory);
                setSelectedIssueIds([]);
              }}
            >
              {ISSUE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>

            <Select
              id="capa-severity"
              name="severity"
              label="Severity"
              value={severity}
              onChange={(e) => setSeverity(e.target.value as SupportIssueSeverity)}
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Critical">Critical</option>
            </Select>
          </div>

          <div>
            <label
              htmlFor="capa-problem-statement"
              className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
            >
              Problem Statement <span className="text-red-500">*</span>
            </label>
            <textarea
              id="capa-problem-statement"
              name="problemStatement"
              rows={3}
              required
              value={problemStatement}
              onChange={(e) => setProblemStatement(e.target.value)}
              placeholder="Describe the systemic service issue across affected clients..."
              className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          {availableIssues.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Link unlinked issues from any client (same category)
              </p>
              <div className="max-h-36 space-y-1 overflow-y-auto rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-2">
                {availableIssues.map((iss) => (
                  <label
                    key={iss.id}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-[var(--surface)]"
                  >
                    <input
                      type="checkbox"
                      checked={selectedIssueIds.includes(iss.id)}
                      onChange={() => toggleIssue(iss.id)}
                    />
                    <span className="font-medium text-[var(--text-primary)]">
                      {iss.issueNumber}
                    </span>
                    <span className="truncate text-[var(--text-secondary)]">
                      {iss.title}
                    </span>
                    <span className="ml-auto shrink-0 text-[11px] text-[var(--text-muted)]">
                      {iss.companyName}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {canAssign && (
              <Select
                id="capa-owner"
                name="ownerEmployeeId"
                label="CAPA Owner"
                value={ownerEmployeeId}
                onChange={(e) => setOwnerEmployeeId(e.target.value)}
              >
                <option value="">Assign to me</option>
                {employeeOptions.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </Select>
            )}
            <Input
              id="capa-target-date"
              name="targetDate"
              type="date"
              label="Target Date (optional)"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              type="button"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button variant="primary" type="submit" loading={submitting}>
              Create CAPA
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
