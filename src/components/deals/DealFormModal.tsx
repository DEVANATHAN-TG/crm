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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isEditing ? 'Edit Deal' : 'Create New Deal'}
            </h2>
            <p className="text-xs text-slate-500">
              {workspace.companyName} · Amounts in {workspace.currencyCode}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Deal Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={dealName}
                onChange={(e) => setDealName(e.target.value)}
                placeholder="e.g., Vertex 24x7 Managed NOC & Helpdesk"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Company <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={companyId}
                onChange={(e) => setCompanyId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              >
                {activeCompanies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Primary Contact
              </label>
              <select
                value={resolvedContactId}
                onChange={(e) => setContactId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              >
                {companyContacts.length === 0 ? (
                  <option value="">No contacts on company</option>
                ) : (
                  companyContacts.map((ct) => (
                    <option key={ct.id} value={ct.id}>
                      {ct.fullName}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Pipeline <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={pipelineId}
                onChange={(e) => setPipelineId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              >
                {activePipelines.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.pipelineName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Stage <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={resolvedStageId}
                onChange={(e) => setDealStageId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              >
                {pipelineStages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.stageName} ({s.probability ?? 0}%)
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Service / Product <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={serviceProduct}
                onChange={(e) => setServiceProduct(e.target.value)}
                placeholder="e.g., Cloud Disaster Recovery"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Deal Value ({workspace.currencyCode}){' '}
                <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={0}
                required
                value={dealValue}
                onChange={(e) => setDealValue(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Expected Closing Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={expectedClosingDate}
                onChange={(e) => setExpectedClosingDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              />
            </div>

            {canAssign && (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Deal Manager
                </label>
                <select
                  value={assignedEmployeeId}
                  onChange={(e) => setAssignedEmployeeId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
                >
                  <option value="">Unassigned</option>
                  {assignableEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.designation})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              {isEditing ? 'Save Changes' : 'Create Deal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
