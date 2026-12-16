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
import { Button, Input, Select } from '@/components/ui';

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--backdrop)] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Atomic Lead Conversion"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-popover)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-tint)] text-[var(--accent)]">
              <ArrowRightLeft className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Convert Lead
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Convert {lead.fullName} into Company, Contact, and optional Deal
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {/* Step 1: Company */}
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                <Building2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                1. Company Record
              </span>
              <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCompanyMode('new')}
                  className={`rounded-[4px] px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    companyMode === 'new'
                      ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Create New
                </button>
                <button
                  type="button"
                  onClick={() => setCompanyMode('existing')}
                  className={`rounded-[4px] px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    companyMode === 'existing'
                      ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Link Existing
                </button>
              </div>
            </div>

            {companyMode === 'new' ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Company Name"
                  required
                  type="text"
                  value={newCompanyName}
                  onChange={(e) => setNewCompanyName(e.target.value)}
                  wrapperClassName="sm:col-span-2"
                />
                <Input
                  label="Industry"
                  type="text"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                />
                <Input
                  label="Website"
                  type="url"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://example.com"
                />
              </div>
            ) : (
              <Select
                label="Select Existing Company"
                value={selectedCompanyId}
                onChange={(e) => setSelectedCompanyId(e.target.value)}
                options={activeCompanies.map((c) => ({
                  value: c.id,
                  label: `${c.companyName} (${c.industry ?? 'Enterprise'})`,
                }))}
              />
            )}
          </div>

          {/* Step 2: Contact Preview */}
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
              <UserPlus className="h-3.5 w-3.5 text-[var(--accent)]" />
              2. Contact Record (Auto-linked to Lead)
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--text-primary)]">
                {lead.fullName}
              </span>{' '}
              · {lead.emailAddress} · {lead.phoneNumber ?? 'No phone'}
            </p>
          </div>

          {/* Step 3: Optional Deal */}
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                <Briefcase className="h-3.5 w-3.5 text-[var(--accent)]" />
                3. Initial Deal Opportunity
              </span>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={createDeal}
                  onChange={(e) => setCreateDeal(e.target.checked)}
                  className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent)]"
                />
                Create Deal on Conversion
              </label>
            </div>

            {createDeal && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Deal Name"
                  required
                  type="text"
                  value={dealName}
                  onChange={(e) => setDealName(e.target.value)}
                  wrapperClassName="sm:col-span-2"
                />
                <Select
                  label="Pipeline"
                  value={pipelineId}
                  onChange={(e) => setPipelineId(e.target.value)}
                  options={activePipelines.map((p) => ({
                    value: p.id,
                    label: p.pipelineName,
                  }))}
                />
                <Select
                  label="Initial Stage"
                  value={resolvedStageId}
                  onChange={(e) => setStageId(e.target.value)}
                  options={openStagesForPipeline.map((s) => ({
                    value: s.id,
                    label: s.stageName,
                  }))}
                />
                <Input
                  label={`Deal Value (${workspace.currencyCode})`}
                  type="number"
                  min={0}
                  required
                  value={dealValue}
                  onChange={(e) => setDealValue(e.target.value)}
                />
                <Input
                  label="Expected Closing Date"
                  type="date"
                  required
                  value={expectedClosingDate}
                  onChange={(e) => setExpectedClosingDate(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Confirm Conversion
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
