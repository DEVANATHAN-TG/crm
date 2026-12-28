'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Briefcase,
  Building2,
  UserPlus,
  X,
} from 'lucide-react';
import { Lead } from '@/types/crm';
import { apiClient, ApiError } from '@/lib/api/client';
import { ConvertLeadResponse, extractId, leadsApi } from '@/lib/api/leads';
import { usePipelines } from '@/hooks/usePipelines';
import { Button, Input, Select } from '@/components/ui';
import { Modal } from '@/components/shared/Modal';

interface CompanyOption {
  id: string;
  companyName: string;
  industry?: string;
}

interface ConvertLeadModalProps {
  isOpen: boolean;
  onClose: () => void;
  lead: Lead;
  onConverted?: (result: ConvertLeadResponse) => void;
}

export function ConvertLeadModal({
  isOpen,
  onClose,
  lead,
  onConverted,
}: ConvertLeadModalProps) {
  const { pipelines } = usePipelines();

  const [companyMode, setCompanyMode] = useState<'new' | 'existing'>('new');
  const [companySearch, setCompanySearch] = useState('');
  const [companyOptions, setCompanyOptions] = useState<CompanyOption[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const [newCompanyName, setNewCompanyName] = useState(
    lead.companyName ?? `${lead.fullName} Enterprise`
  );
  const [industry, setIndustry] = useState('');
  const [website, setWebsite] = useState('');

  const [createDeal, setCreateDeal] = useState(true);
  const [dealName, setDealName] = useState(
    `${lead.companyName ?? lead.fullName} - ${lead.serviceInterested}`
  );
  const [pipelineId, setPipelineId] = useState('');
  const [stageId, setStageId] = useState('');
  const [dealValue, setDealValue] = useState('0');
  const [expectedClosingDate, setExpectedClosingDate] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activePipelineId = useMemo(() => {
    if (pipelineId && pipelines.some((p) => p.id === pipelineId)) {
      return pipelineId;
    }
    return pipelines.find((p) => p.isDefault)?.id ?? pipelines[0]?.id ?? '';
  }, [pipelineId, pipelines]);

  const openStages = useMemo(() => {
    const pipeline = pipelines.find((p) => p.id === activePipelineId);
    return (
      pipeline?.stages
        .filter((s) => s.stageCategory === 'Open')
        .sort((a, b) => a.stageOrder - b.stageOrder) ?? []
    );
  }, [pipelines, activePipelineId]);

  const activeStageId = useMemo(() => {
    if (stageId && openStages.some((s) => s.id === stageId)) return stageId;
    return openStages[0]?.id ?? '';
  }, [stageId, openStages]);

  useEffect(() => {
    if (!isOpen || companyMode !== 'existing') return;
    let active = true;

    const timer = setTimeout(() => {
      const qs = new URLSearchParams({ isArchived: 'false', limit: '25' });
      if (companySearch.trim()) qs.set('search', companySearch.trim());

      apiClient
        .getWithMeta<Array<{ _id?: string; id?: string; companyName: string; industry?: string }>>(
          `/api/companies?${qs.toString()}`
        )
        .then(({ data }) => {
          if (!active) return;
          const mapped = data.map((c) => ({
            id: extractId(c),
            companyName: c.companyName,
            industry: c.industry,
          }));
          setCompanyOptions(mapped);
          if (!selectedCompanyId && mapped.length > 0) {
            setSelectedCompanyId(mapped[0].id);
          }
        })
        .catch(() => {
          if (active) setCompanyOptions([]);
        });
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isOpen, companyMode, companySearch, selectedCompanyId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (companyMode === 'existing' && !selectedCompanyId) {
      setError('Please select an existing company.');
      return;
    }
    if (companyMode === 'new' && !newCompanyName.trim()) {
      setError('Company name is required.');
      return;
    }
    if (createDeal && !dealName.trim()) {
      setError('Deal name is required.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await leadsApi.convertLead(lead.id, {
        company:
          companyMode === 'existing'
            ? { mode: 'existing', companyId: selectedCompanyId }
            : {
                mode: 'new',
                companyName: newCompanyName.trim(),
                industry: industry.trim() || undefined,
                website: website.trim() || undefined,
              },
        contact: {
          fullName: lead.fullName,
          email: lead.emailAddress,
          phone: lead.phoneNumber,
        },
        createDeal,
        ...(createDeal
          ? {
              deal: {
                dealName: dealName.trim(),
                pipelineId: activePipelineId || undefined,
                dealStageId: activeStageId || undefined,
                serviceProduct: lead.serviceInterested || undefined,
                dealValue: Math.max(0, Number(dealValue) || 0),
                expectedClosingDate: expectedClosingDate || null,
              },
            }
          : {}),
      });

      onConverted?.(result);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'ALREADY_CONVERTED') {
          setError('This lead has already been converted.');
        } else {
          setError(err.message);
        }
      } else {
        setError('Failed to convert lead.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Convert Lead"
      isSubmitting={isSubmitting}
      maxWidthClassName="max-w-2xl"
      panelClassName="max-h-[90vh] overflow-y-auto rounded-[var(--radius-md)] shadow-[var(--shadow-drawer)]"
    >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-tint)] text-[var(--accent)]">
              <ArrowRightLeft className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
                Convert Lead
              </h2>
              <p className="text-[12px] text-[var(--text-secondary)]">
                Atomically creates company, contact, and optional deal for{' '}
                <strong>{lead.fullName}</strong>.
              </p>
            </div>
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

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-3 py-2.5 text-xs text-[var(--status-lost)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Step 1: Company */}
          <section className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border)] p-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Building2 className="h-4 w-4 text-[var(--accent)]" />
                Company
              </h3>
              <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCompanyMode('new')}
                  className={`rounded-[var(--radius-xs)] px-2.5 py-1 font-medium cursor-pointer ${
                    companyMode === 'new'
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Create New
                </button>
                <button
                  type="button"
                  onClick={() => setCompanyMode('existing')}
                  className={`rounded-[var(--radius-xs)] px-2.5 py-1 font-medium cursor-pointer ${
                    companyMode === 'existing'
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Link Existing
                </button>
              </div>
            </div>

            {companyMode === 'new' ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Input
                    label="Company Name"
                    required
                    value={newCompanyName}
                    onChange={(e) => setNewCompanyName(e.target.value)}
                  />
                </div>
                <Input
                  label="Industry"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="e.g., SaaS"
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
              <div className="space-y-2.5">
                <Input
                  label="Search Companies"
                  value={companySearch}
                  onChange={(e) => setCompanySearch(e.target.value)}
                  placeholder="Type company name..."
                />
                <Select
                  label="Select Company"
                  required
                  value={selectedCompanyId}
                  onChange={(e) => setSelectedCompanyId(e.target.value)}
                >
                  <option value="">Select a company...</option>
                  {companyOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.companyName}
                      {c.industry ? ` (${c.industry})` : ''}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </section>

          {/* Step 2: Contact preview */}
          <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <UserPlus className="h-4 w-4 text-[var(--accent)]" />
              Contact (from Lead)
            </h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {lead.fullName} · {lead.emailAddress}
              {lead.phoneNumber ? ` · ${lead.phoneNumber}` : ''}
            </p>
          </section>

          {/* Step 3: Optional Deal */}
          <section className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border)] p-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Briefcase className="h-4 w-4 text-[var(--accent)]" />
                Deal
              </h3>
              <label
                htmlFor="convert-create-deal"
                className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
              >
                <input
                  id="convert-create-deal"
                  name="createDeal"
                  type="checkbox"
                  checked={createDeal}
                  onChange={(e) => setCreateDeal(e.target.checked)}
                />
                Create deal
              </label>
            </div>

            {createDeal && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Input
                    label="Deal Name"
                    required
                    value={dealName}
                    onChange={(e) => setDealName(e.target.value)}
                  />
                </div>
                <Select
                  label="Pipeline"
                  value={activePipelineId}
                  onChange={(e) => {
                    setPipelineId(e.target.value);
                    setStageId('');
                  }}
                >
                  {pipelines.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.pipelineName}
                      {p.isDefault ? ' (Default)' : ''}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Initial Stage"
                  value={activeStageId}
                  onChange={(e) => setStageId(e.target.value)}
                >
                  {openStages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.stageName}
                    </option>
                  ))}
                </Select>
                <Input
                  label="Deal Value"
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={dealValue}
                  onChange={(e) => setDealValue(e.target.value)}
                />
                <Input
                  label="Expected Close Date"
                  type="date"
                  value={expectedClosingDate}
                  onChange={(e) => setExpectedClosingDate(e.target.value)}
                />
              </div>
            )}
          </section>

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? 'Converting...' : 'Convert Lead'}
            </Button>
          </div>
        </form>
    </Modal>
  );
}
