'use client';

import React, { useMemo, useState } from 'react';
import { ArrowRightLeft, Building2, UserPlus, Briefcase, X } from 'lucide-react';
import {
  Company,
  Contact,
  Deal,
  HistoryRecord,
  Lead,
  Pipeline,
  SecurityAuditLog,
} from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import { selectCurrentUser } from '@/store/rbac';

export interface AtomicConversionPayload {
  company: Company;
  isNewCompany: boolean;
  contact: Contact;
  deal?: Deal;
  convertedAt: string;
  historyRecord: HistoryRecord;
  auditLog: SecurityAuditLog;
}

interface ConvertLeadModalProps {
  isOpen: boolean;
  onClose: () => void;
  lead: Lead;
  existingCompanies: Company[];
  pipelines: Pipeline[];
  onConvert: (payload: AtomicConversionPayload) => void;
}

export function ConvertLeadModal({
  isOpen,
  onClose,
  lead,
  existingCompanies,
  pipelines,
  onConvert,
}: ConvertLeadModalProps) {
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);

  const activeCompanies = useMemo(
    () => existingCompanies.filter((c) => !c.isArchived),
    [existingCompanies]
  );

  const activePipelines = useMemo(
    () => pipelines.filter((p) => !p.isArchived),
    [pipelines]
  );

  const [companyMode, setCompanyMode] = useState<'new' | 'existing'>('new');
  const [selectedCompanyId, setSelectedCompanyId] = useState(
    activeCompanies[0]?.id ?? ''
  );
  const [newCompanyName, setNewCompanyName] = useState(
    lead.companyName ?? `${lead.fullName} Enterprise`
  );
  const [industry, setIndustry] = useState('IT & Enterprise Services');
  const [website, setWebsite] = useState('');

  const [createDeal, setCreateDeal] = useState(true);
  const [dealName, setDealName] = useState(
    `${lead.companyName ?? lead.fullName} - ${lead.serviceInterested}`
  );
  const [pipelineId, setPipelineId] = useState(
    activePipelines.find((p) => p.isDefault)?.id ?? activePipelines[0]?.id ?? ''
  );

  const openStagesForPipeline = useMemo(() => {
    const pipeline = activePipelines.find((p) => p.id === pipelineId);
    return (
      pipeline?.stages
        .filter((s) => !s.isArchived && s.stageCategory === 'Open')
        .sort((a, b) => a.stageOrder - b.stageOrder) ?? []
    );
  }, [activePipelines, pipelineId]);

  const [stageId, setStageId] = useState(
    openStagesForPipeline[0]?.id ?? ''
  );
  const [dealValue, setDealValue] = useState('1200000');
  const [expectedClosingDate, setExpectedClosingDate] = useState('2027-01-31');

  if (!isOpen) return null;

  const resolvedStageId =
    openStagesForPipeline.some((s) => s.id === stageId)
      ? stageId
      : openStagesForPipeline[0]?.id ?? '';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nowIso = new Date().toISOString();
    const ts = Date.now();

    let targetCompany: Company;
    let isNewCompany = false;

    if (companyMode === 'existing' && selectedCompanyId) {
      const found = activeCompanies.find((c) => c.id === selectedCompanyId);
      targetCompany =
        found ?? {
          id: `comp_${ts}`,
          workspaceId: workspace.id,
          companyName: newCompanyName.trim() || 'Converted Company',
          industry: industry.trim() || undefined,
          website: website.trim() || undefined,
          assignedEmployeeId: lead.assignedEmployeeId ?? currentUser.id,
          createdBy: currentUser.id,
          isArchived: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
    } else {
      isNewCompany = true;
      targetCompany = {
        id: `comp_${ts}`,
        workspaceId: workspace.id,
        companyName: newCompanyName.trim(),
        industry: industry.trim() || undefined,
        website: website.trim() || undefined,
        assignedEmployeeId: lead.assignedEmployeeId ?? currentUser.id,
        createdBy: currentUser.id,
        isArchived: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    }

    const contact: Contact = {
      id: `cont_${ts}`,
      workspaceId: workspace.id,
      fullName: lead.fullName,
      email: lead.emailAddress,
      phone: lead.phoneNumber ?? '—',
      companyId: targetCompany.id,
      assignedEmployeeId: lead.assignedEmployeeId ?? currentUser.id,
      sourceLeadId: lead.id,
      isArchived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const deal: Deal | undefined = createDeal
      ? {
          id: `deal_${ts}`,
          workspaceId: workspace.id,
          dealName: dealName.trim() || `${targetCompany.companyName} Deal`,
          companyId: targetCompany.id,
          contactId: contact.id,
          pipelineId,
          dealStageId: resolvedStageId,
          relatedLeadId: lead.id,
          serviceProduct: lead.serviceInterested,
          dealValue: Math.max(0, Number(dealValue) || 0),
          expectedClosingDate,
          assignedEmployeeId: lead.assignedEmployeeId ?? currentUser.id,
          closureStatus: 'Open',
          isArchived: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        }
      : undefined;

    const historyRecord: HistoryRecord = {
      id: `hist_${ts}`,
      entityType: 'Lead',
      entityId: lead.id,
      actionType: 'Lead Converted (Atomic)',
      previousValue: `Lead Status: ${lead.leadStatus}`,
      newValue: `Company: ${targetCompany.companyName} | Contact: ${contact.fullName}${
        deal ? ` | Deal: ${deal.dealName}` : ''
      }`,
      performedBy: currentUser.id,
      createdAt: nowIso,
    };

    const auditLog: SecurityAuditLog = {
      id: `audit_${ts}`,
      actorId: currentUser.id,
      action: 'LEAD_CONVERTED_ATOMIC',
      targetCollection: 'leads',
      targetId: lead.id,
      previousValue: `leadStatus: ${lead.leadStatus}`,
      newValue: `convertedCompanyId: ${targetCompany.id}, convertedContactId: ${contact.id}${
        deal ? `, convertedDealId: ${deal.id}` : ''
      }`,
      createdAt: nowIso,
    };

    onConvert({
      company: targetCompany,
      isNewCompany,
      contact,
      deal,
      convertedAt: nowIso,
      historyRecord,
      auditLog,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <ArrowRightLeft className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Atomic Lead Conversion
              </h2>
              <p className="text-xs text-slate-500">
                Convert {lead.fullName} into Company, Contact, and optional Deal
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {/* Step 1: Company */}
          <div className="rounded-lg border border-slate-200 p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-700">
                <Building2 className="h-3.5 w-3.5 text-indigo-600" />
                1. Company Record
              </span>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCompanyMode('new')}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    companyMode === 'new'
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Create New
                </button>
                <button
                  type="button"
                  onClick={() => setCompanyMode('existing')}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    companyMode === 'existing'
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Link Existing
                </button>
              </div>
            </div>

            {companyMode === 'new' ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Company Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newCompanyName}
                    onChange={(e) => setNewCompanyName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Industry
                  </label>
                  <input
                    type="text"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Website
                  </label>
                  <input
                    type="url"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://example.com"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Select Existing Company
                </label>
                <select
                  value={selectedCompanyId}
                  onChange={(e) => setSelectedCompanyId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                >
                  {activeCompanies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.companyName} ({c.industry ?? 'Enterprise'})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Step 2: Contact Preview */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-700">
              <UserPlus className="h-3.5 w-3.5 text-indigo-600" />
              2. Contact Record (Auto-linked to Lead)
            </div>
            <p className="text-xs text-slate-600">
              <span className="font-semibold text-slate-900">
                {lead.fullName}
              </span>{' '}
              · {lead.emailAddress} · {lead.phoneNumber ?? 'No phone'}
            </p>
          </div>

          {/* Step 3: Optional Deal */}
          <div className="rounded-lg border border-slate-200 p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-700">
                <Briefcase className="h-3.5 w-3.5 text-indigo-600" />
                3. Initial Deal Opportunity
              </span>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={createDeal}
                  onChange={(e) => setCreateDeal(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Create Deal on Conversion
              </label>
            </div>

            {createDeal && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Deal Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={dealName}
                    onChange={(e) => setDealName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Pipeline
                  </label>
                  <select
                    value={pipelineId}
                    onChange={(e) => setPipelineId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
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
                    Initial Stage
                  </label>
                  <select
                    value={resolvedStageId}
                    onChange={(e) => setStageId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                  >
                    {openStagesForPipeline.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.stageName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Deal Value ({workspace.currencyCode})
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={dealValue}
                    onChange={(e) => setDealValue(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Expected Closing Date
                  </label>
                  <input
                    type="date"
                    required
                    value={expectedClosingDate}
                    onChange={(e) => setExpectedClosingDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                  />
                </div>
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
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Confirm Atomic Conversion
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
