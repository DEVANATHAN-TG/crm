'use client';

import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  Company,
  Contact,
  Deal,
  Employee,
  Pipeline,
} from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import {
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import { Button, Input, Select } from '@/components/ui';

interface DealFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDeal?: Deal | null;
  companies: Company[];
  contacts: Contact[];
  pipelines: Pipeline[];
  assignableEmployees: Employee[];
  onSave: (deal: Deal) => void;
}

export function DealFormModal({
  isOpen,
  onClose,
  initialDeal,
  companies,
  contacts,
  pipelines,
  assignableEmployees,
  onSave,
}: DealFormModalProps) {
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const canAssign = hasAction(permissions, 'Deals', 'Assign');

  const activeCompanies = useMemo(
    () => companies.filter((c) => !c.isArchived),
    [companies]
  );
  const activePipelines = useMemo(
    () => pipelines.filter((p) => !p.isArchived),
    [pipelines]
  );

  const [dealName, setDealName] = useState(initialDeal?.dealName ?? '');
  const [companyId, setCompanyId] = useState(
    initialDeal?.companyId ?? activeCompanies[0]?.id ?? ''
  );
  const [contactId, setContactId] = useState(initialDeal?.contactId ?? '');
  const [pipelineId, setPipelineId] = useState(
    initialDeal?.pipelineId ??
      activePipelines.find((p) => p.isDefault)?.id ??
      activePipelines[0]?.id ??
      ''
  );
  const [dealStageId, setDealStageId] = useState(
    initialDeal?.dealStageId ?? ''
  );
  const [serviceProduct, setServiceProduct] = useState(
    initialDeal?.serviceProduct ?? ''
  );
  const [dealValue, setDealValue] = useState(
    String(initialDeal?.dealValue ?? 500000)
  );
  const [expectedClosingDate, setExpectedClosingDate] = useState(
    initialDeal?.expectedClosingDate ?? '2027-01-31'
  );
  const [assignedEmployeeId, setAssignedEmployeeId] = useState(
    initialDeal?.assignedEmployeeId ?? currentUser.id
  );

  const companyContacts = useMemo(
    () =>
      contacts.filter((ct) => !ct.isArchived && ct.companyId === companyId),
    [contacts, companyId]
  );

  const pipelineStages = useMemo(() => {
    const pipe = activePipelines.find((p) => p.id === pipelineId);
    return (
      pipe?.stages
        .filter((s) => !s.isArchived)
        .sort((a, b) => a.stageOrder - b.stageOrder) ?? []
    );
  }, [activePipelines, pipelineId]);

  if (!isOpen) return null;

  const isEditing = Boolean(initialDeal);
  const resolvedContactId = companyContacts.some((c) => c.id === contactId)
    ? contactId
    : companyContacts[0]?.id ?? '';
  const resolvedStageId = pipelineStages.some((s) => s.id === dealStageId)
    ? dealStageId
    : pipelineStages[0]?.id ?? '';

  const selectedStage = pipelineStages.find((s) => s.id === resolvedStageId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dealName.trim() || !companyId || !pipelineId || !resolvedStageId) {
      return;
    }

    const nowIso = new Date().toISOString();
    const closureStatus =
      selectedStage?.stageCategory === 'Won'
        ? 'Won'
        : selectedStage?.stageCategory === 'Lost'
        ? 'Lost'
        : 'Open';

    const saved: Deal = {
      id: initialDeal?.id ?? `deal_${Date.now()}`,
      workspaceId: workspace.id,
      dealName: dealName.trim(),
      companyId,
      contactId: resolvedContactId || initialDeal?.contactId || '',
      pipelineId,
      dealStageId: resolvedStageId,
      relatedLeadId: initialDeal?.relatedLeadId,
      serviceProduct: serviceProduct.trim() || 'IT Solutions & Consulting',
      dealValue: Math.max(0, Number(dealValue) || 0),
      expectedClosingDate,
      assignedEmployeeId: canAssign
        ? assignedEmployeeId || undefined
        : initialDeal?.assignedEmployeeId ?? currentUser.id,
      closureStatus,
      lostReason:
        closureStatus === 'Lost' ? initialDeal?.lostReason : undefined,
      closedAt:
        closureStatus === 'Open'
          ? undefined
          : initialDeal?.closedAt ?? nowIso,
      isArchived: initialDeal?.isArchived ?? false,
      createdAt: initialDeal?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    onSave(saved);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--backdrop)] p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-popover)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              {isEditing ? 'Edit Deal' : 'Create New Deal'}
            </h2>
            <p className="text-[12px] text-[var(--text-secondary)]">
              {workspace.companyName} · Amounts in {workspace.currencyCode}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Input
                label="Deal Title *"
                type="text"
                required
                value={dealName}
                onChange={(e) => setDealName(e.target.value)}
                placeholder="e.g., Vertex 24x7 Managed NOC & Helpdesk"
              />
            </div>

            <Select
              label="Company *"
              required
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
              options={activeCompanies.map((c) => ({
                value: c.id,
                label: c.companyName,
              }))}
            />

            <Select
              label="Primary Contact"
              value={resolvedContactId}
              onChange={(e) => setContactId(e.target.value)}
              options={
                companyContacts.length === 0
                  ? [{ value: '', label: 'No contacts on company' }]
                  : companyContacts.map((ct) => ({
                      value: ct.id,
                      label: ct.fullName,
                    }))
              }
            />

            <Select
              label="Pipeline *"
              required
              value={pipelineId}
              onChange={(e) => setPipelineId(e.target.value)}
              options={activePipelines.map((p) => ({
                value: p.id,
                label: p.pipelineName,
              }))}
            />

            <Select
              label="Stage *"
              required
              value={resolvedStageId}
              onChange={(e) => setDealStageId(e.target.value)}
              options={pipelineStages.map((s) => ({
                value: s.id,
                label: `${s.stageName} (${s.probability ?? 0}%)`,
              }))}
            />

            <div className="sm:col-span-2">
              <Input
                label="Service / Product *"
                type="text"
                required
                value={serviceProduct}
                onChange={(e) => setServiceProduct(e.target.value)}
                placeholder="e.g., Cloud Disaster Recovery"
              />
            </div>

            <Input
              label={`Deal Value (${workspace.currencyCode}) *`}
              type="number"
              min={0}
              required
              value={dealValue}
              onChange={(e) => setDealValue(e.target.value)}
            />

            <Input
              label="Expected Closing Date *"
              type="date"
              required
              value={expectedClosingDate}
              onChange={(e) => setExpectedClosingDate(e.target.value)}
            />

            {canAssign && (
              <div className="sm:col-span-2">
                <Select
                  label="Deal Manager"
                  value={assignedEmployeeId}
                  onChange={(e) => setAssignedEmployeeId(e.target.value)}
                  options={[
                    { value: '', label: 'Unassigned' },
                    ...assignableEmployees.map((emp) => ({
                      value: emp.id,
                      label: `${emp.fullName} (${emp.designation})`,
                    })),
                  ]}
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {isEditing ? 'Save Changes' : 'Create Deal'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
