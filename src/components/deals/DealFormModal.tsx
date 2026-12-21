'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { Deal } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import {
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { usePipelines } from '@/hooks/usePipelines';
import { companiesApi, mapCompanyDto } from '@/lib/api/companies';
import { contactsApi, mapContactDto } from '@/lib/api/contacts';
import { dealsApi, mapDealDto } from '@/lib/api/deals';
import { ApiError } from '@/lib/api/client';
import { Button, Input, Select } from '@/components/ui';

interface DealFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDeal?: Deal | null;
  expectedVersion?: number;
  defaultPipelineId?: string;
  onSaved?: (deal: Deal) => void;
}

export function DealFormModal({
  isOpen,
  onClose,
  initialDeal,
  expectedVersion = 0,
  defaultPipelineId,
  onSaved,
}: DealFormModalProps) {
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const { employees: assignableEmployees } = useEmployeeOptions();
  const { pipelines } = usePipelines();
  const canAssign = hasAction(permissions, 'Deals', 'Assign');

  const [dealName, setDealName] = useState(initialDeal?.dealName ?? '');
  const [companySearch, setCompanySearch] = useState('');
  const [companyOptions, setCompanyOptions] = useState<
    Array<{ id: string; companyName: string }>
  >([]);
  const [companyId, setCompanyId] = useState(initialDeal?.companyId ?? '');
  const [contactOptions, setContactOptions] = useState<
    Array<{ id: string; fullName: string }>
  >([]);
  const [contactId, setContactId] = useState(initialDeal?.contactId ?? '');
  const [pipelineId, setPipelineId] = useState(
    initialDeal?.pipelineId ?? defaultPipelineId ?? ''
  );
  const [dealStageId, setDealStageId] = useState(
    initialDeal?.dealStageId ?? ''
  );
  const [serviceProduct, setServiceProduct] = useState(
    initialDeal?.serviceProduct ?? ''
  );
  const [dealValue, setDealValue] = useState(
    String(initialDeal?.dealValue ?? 0)
  );
  const [expectedClosingDate, setExpectedClosingDate] = useState(
    initialDeal?.expectedClosingDate
      ? initialDeal.expectedClosingDate.slice(0, 10)
      : '2027-01-31'
  );
  const [assignedEmployeeId, setAssignedEmployeeId] = useState(
    initialDeal?.assignedEmployeeId ?? (canAssign ? currentUser.id : '')
  );
  const [lostReason, setLostReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activePipelineId = useMemo(() => {
    if (pipelineId && pipelines.some((p) => p.id === pipelineId)) {
      return pipelineId;
    }
    return pipelines.find((p) => p.isDefault)?.id ?? pipelines[0]?.id ?? '';
  }, [pipelineId, pipelines]);

  const pipelineStages = useMemo(() => {
    const pipe = pipelines.find((p) => p.id === activePipelineId);
    return pipe
      ? [...pipe.stages].sort((a, b) => a.stageOrder - b.stageOrder)
      : [];
  }, [pipelines, activePipelineId]);

  const activeStageId = useMemo(() => {
    if (dealStageId && pipelineStages.some((s) => s.id === dealStageId)) {
      return dealStageId;
    }
    return pipelineStages[0]?.id ?? '';
  }, [dealStageId, pipelineStages]);

  const selectedStage = pipelineStages.find((s) => s.id === activeStageId);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const timer = setTimeout(() => {
      companiesApi
        .listCompanies({
          search: companySearch.trim() || undefined,
          isArchived: false,
          limit: 20,
        })
        .then(({ items }) => {
          if (!active) return;
          const mapped = items.map((c) => ({
            id: mapCompanyDto(c).company.id,
            companyName: c.companyName,
          }));
          setCompanyOptions(mapped);
          if (!companyId && mapped.length > 0) {
            setCompanyId(mapped[0].id);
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
  }, [isOpen, companySearch, companyId]);

  useEffect(() => {
    if (!isOpen || !companyId) return;
    let active = true;

    contactsApi
      .listContacts({ companyId, isArchived: false, limit: 50 })
      .then(({ items }) => {
        if (!active) return;
        const mapped = items.map((ct) => ({
          id: mapContactDto(ct).contact.id,
          fullName: ct.fullName,
        }));
        setContactOptions(mapped);
        setContactId((prev) =>
          prev && mapped.some((m) => m.id === prev) ? prev : mapped[0]?.id ?? ''
        );
      })
      .catch(() => {
        if (active) setContactOptions([]);
      });

    return () => {
      active = false;
    };
  }, [isOpen, companyId]);

  if (!isOpen) return null;

  const isEditing = Boolean(initialDeal);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedValue = Number(dealValue);
    if (!Number.isFinite(parsedValue) || parsedValue < 0) {
      setFormError('Deal value must be a non-negative number.');
      return;
    }
    if (!dealName.trim() || !companyId || !contactId || !activePipelineId || !activeStageId) {
      setFormError('Please fill in all required fields.');
      return;
    }
    if (selectedStage?.stageCategory === 'Lost' && !isEditing && !lostReason.trim()) {
      setFormError('Lost reason is required when creating a deal in a Lost stage.');
      return;
    }

    setIsSubmitting(true);
    try {
      const dto =
        isEditing && initialDeal
          ? await dealsApi.updateDeal(initialDeal.id, {
              dealName: dealName.trim(),
              companyId,
              contactId,
              pipelineId: activePipelineId,
              dealStageId: activeStageId,
              serviceProduct: serviceProduct.trim() || 'General',
              dealValue: dealValue.trim(),
              expectedClosingDate,
              ...(canAssign
                ? { assignedEmployeeId: assignedEmployeeId || null }
                : {}),
              expectedVersion,
            })
          : await dealsApi.createDeal({
              dealName: dealName.trim(),
              companyId,
              contactId,
              pipelineId: activePipelineId,
              dealStageId: activeStageId,
              serviceProduct: serviceProduct.trim() || 'General',
              dealValue: dealValue.trim(),
              expectedClosingDate,
              ...(canAssign && assignedEmployeeId
                ? { assignedEmployeeId }
                : {}),
              ...(selectedStage?.stageCategory === 'Lost'
                ? { lostReason: lostReason.trim() }
                : {}),
            });

      onSaved?.(mapDealDto(dto).deal);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409 && err.code === 'VERSION_CONFLICT') {
          setFormError(
            'This record was changed by someone else. Reload and try again.'
          );
        } else {
          setFormError(err.message);
        }
      } else {
        setFormError('Failed to save deal.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--backdrop)] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Edit Deal' : 'Create New Deal'}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-drawer)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
          <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
            {isEditing ? 'Edit Deal' : 'Create New Deal'}
          </h2>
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
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-3 py-2 text-xs text-[var(--status-lost)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <Input
            label="Deal Name"
            required
            value={dealName}
            onChange={(e) => setDealName(e.target.value)}
            placeholder="e.g., Acme Annual Enterprise License"
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Search Company"
              value={companySearch}
              onChange={(e) => setCompanySearch(e.target.value)}
              placeholder="Filter companies..."
            />
            <Select
              label="Company"
              required
              value={companyId}
              onChange={(e) => {
                setCompanyId(e.target.value);
                setContactId('');
              }}
            >
              <option value="">Select company...</option>
              {companyOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </Select>

            <Select
              label="Contact"
              required
              value={contactId}
              onChange={(e) => setContactId(e.target.value)}
            >
              <option value="">Select contact...</option>
              {contactOptions.map((ct) => (
                <option key={ct.id} value={ct.id}>
                  {ct.fullName}
                </option>
              ))}
            </Select>

            <Input
              label="Service / Product"
              required
              value={serviceProduct}
              onChange={(e) => setServiceProduct(e.target.value)}
              placeholder="e.g., CRM Implementation"
            />

            <Select
              label="Pipeline"
              required
              value={activePipelineId}
              onChange={(e) => {
                setPipelineId(e.target.value);
                setDealStageId('');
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
              label="Stage"
              required
              value={activeStageId}
              onChange={(e) => setDealStageId(e.target.value)}
            >
              {pipelineStages.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.stageName} ({s.stageCategory})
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
              required
              value={expectedClosingDate}
              onChange={(e) => setExpectedClosingDate(e.target.value)}
            />

            {canAssign && (
              <Select
                label="Assigned Owner"
                value={assignedEmployeeId}
                onChange={(e) => setAssignedEmployeeId(e.target.value)}
              >
                <option value="">Unassigned</option>
                {assignableEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </Select>
            )}
          </div>

          {!isEditing && selectedStage?.stageCategory === 'Lost' && (
            <Input
              label="Lost Reason"
              required
              value={lostReason}
              onChange={(e) => setLostReason(e.target.value)}
              placeholder="Why was this deal lost?"
            />
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting
                ? 'Saving...'
                : isEditing
                  ? 'Save Changes'
                  : 'Create Deal'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
