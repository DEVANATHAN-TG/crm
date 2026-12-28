'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Search, Sparkles } from 'lucide-react';
import {
  capaApi,
  ChangeRequestPriority,
  ChangeRequestType,
  DeliveredServiceDto,
  SimilarResponse,
  SupportIssueCategory,
  SupportIssueChannel,
  SupportIssueDto,
  SupportIssueRequestType,
  SupportIssueSeverity,
} from '@/lib/api/capa';
import { companiesApi } from '@/lib/api/companies';
import { contactsApi } from '@/lib/api/contacts';
import { ApiError } from '@/lib/api/client';
import { extractErrorMessage } from '@/hooks/useMutationFeedback';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import { Modal } from '@/components/shared/Modal';
import { Button } from '@/components/ui';
import { FormField } from './FormField';
import {
  CHANGE_TYPES,
  DEFAULT_SERVICE_TYPES,
  ISSUE_CATEGORIES,
  severityBadgeClasses,
  statusBadgeClasses,
} from './capaHelpers';

export interface RequestFormModalProps {
  open: boolean;
  defaultType?: SupportIssueRequestType;
  defaultCompanyId?: string;
  defaultCompanyName?: string;
  onClose: () => void;
  onCreated: (record: SupportIssueDto) => void;
}

interface CompanyOption {
  id: string;
  companyName: string;
}

interface ContactOption {
  id: string;
  fullName: string;
}

const INPUT_CLASS =
  'h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60';

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function RequestFormModal({
  open,
  defaultType = 'Issue',
  defaultCompanyId,
  defaultCompanyName,
  onClose,
  onCreated,
}: RequestFormModalProps) {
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

  const isCompanyLocked = Boolean(defaultCompanyId);

  const [requestType, setRequestType] =
    useState<SupportIssueRequestType>(defaultType);

  // Common fields
  const [companyId, setCompanyId] = useState('');
  const [companyLabel, setCompanyLabel] = useState('');
  const [companyQuery, setCompanyQuery] = useState('');
  const [companyDropdownOpen, setCompanyDropdownOpen] = useState(false);
  const [companyOptions, setCompanyOptions] = useState<CompanyOption[]>([]);
  const [contactOptions, setContactOptions] = useState<ContactOption[]>([]);
  const [contactId, setContactId] = useState('');
  const [wonDeals, setWonDeals] = useState<DeliveredServiceDto[]>([]);
  const [dealId, setDealId] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [channel, setChannel] = useState<SupportIssueChannel>('Email');
  const [assignedEmployeeId, setAssignedEmployeeId] = useState('');

  // Issue-specific fields
  const [category, setCategory] = useState<string>('');
  const [severity, setSeverity] = useState<SupportIssueSeverity>('Medium');
  const [affectedUrl, setAffectedUrl] = useState('');
  const [occurredAt, setOccurredAt] = useState('');

  // Change Request-specific fields
  const [changeType, setChangeType] = useState<string>('');
  const [priority, setPriority] = useState<ChangeRequestPriority>('Normal');
  const [neededByDate, setNeededByDate] = useState('');
  const [billable, setBillable] = useState(false);
  const [estimatedHours, setEstimatedHours] = useState('');

  // Similar search (Issue only)
  const [similar, setSimilar] = useState<SimilarResponse | null>(null);
  const [similarLoading, setSimilarLoading] = useState(false);

  // Validation & submit
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => {
      setRequestType(defaultType);
      setCompanyId(defaultCompanyId ?? '');
      setCompanyLabel(defaultCompanyName ?? '');
      setCompanyQuery(defaultCompanyName ?? '');
      setCompanyDropdownOpen(false);
      setContactId('');
      setDealId('');
      setServiceType('');
      setTitle('');
      setDescription('');
      setChannel('Email');
      setAssignedEmployeeId('');
      // Issue defaults
      setCategory('');
      setSeverity('Medium');
      setAffectedUrl('');
      setOccurredAt(getTodayIsoDate());
      // CR defaults
      setChangeType('');
      setPriority('Normal');
      setNeededByDate('');
      setBillable(false);
      setEstimatedHours('');
      // Errors & similar
      setSimilar(null);
      setFormError(null);
      setFieldErrors({});
    });
    return () => cancelAnimationFrame(id);
  }, [open, defaultType, defaultCompanyId, defaultCompanyName]);

  // Searchable Client combobox query
  useEffect(() => {
    if (!open || isCompanyLocked) return;
    const timer = window.setTimeout(() => {
      companiesApi
        .listCompanies({
          page: 1,
          limit: 15,
          search: companyQuery.trim() || undefined,
          isArchived: false,
        })
        .then((res) => {
          setCompanyOptions(
            (res.items ?? []).map((c) => ({
              id: c.id ?? c._id ?? '',
              companyName: c.companyName,
            }))
          );
        })
        .catch(() => setCompanyOptions([]));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [open, isCompanyLocked, companyQuery]);

  // Contacts & Won deals filtered by selected company
  useEffect(() => {
    if (!open || !companyId) {
      const id = requestAnimationFrame(() => {
        setContactOptions([]);
        setContactId('');
        setWonDeals([]);
        setDealId('');
      });
      return () => cancelAnimationFrame(id);
    }

    contactsApi
      .listContacts({ companyId, page: 1, limit: 50, isArchived: false })
      .then((res) => {
        setContactOptions(
          (res.items ?? []).map((c) => ({
            id: c.id ?? c._id ?? '',
            fullName: c.fullName,
          }))
        );
      })
      .catch(() => setContactOptions([]));

    capaApi
      .listIssuesByCompany(companyId, { page: 1, limit: 1 })
      .then((res) => setWonDeals(res.data?.deliveredServices ?? []))
      .catch(() => setWonDeals([]));
  }, [open, companyId]);

  // Issue-only debounced cross-client similarity check
  useEffect(() => {
    if (
      !open ||
      requestType !== 'Issue' ||
      !category ||
      title.trim().length < 5
    ) {
      const id = requestAnimationFrame(() => setSimilar(null));
      return () => cancelAnimationFrame(id);
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSimilarLoading(true);
      capaApi
        .findSimilar(
          {
            serviceType: serviceType || undefined,
            category,
            title: title.trim(),
            description: description.trim() || undefined,
          },
          controller.signal
        )
        .then((res) => {
          if (!controller.signal.aborted) setSimilar(res);
        })
        .catch(() => {
          if (!controller.signal.aborted) setSimilar(null);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSimilarLoading(false);
        });
    }, 500);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, requestType, serviceType, category, title, description]);

  const handleTypeSwitch = (nextType: SupportIssueRequestType) => {
    if (nextType === requestType) return;
    setRequestType(nextType);
    // Reset only type-specific fields; keep common fields intact
    setCategory('');
    setSeverity('Medium');
    setAffectedUrl('');
    setOccurredAt(getTodayIsoDate());
    setChangeType('');
    setPriority('Normal');
    setNeededByDate('');
    setBillable(false);
    setEstimatedHours('');
    setSimilar(null);
    setFieldErrors({});
    setFormError(null);
  };

  const handleDealChange = (nextDealId: string) => {
    setDealId(nextDealId);
    const deal = wonDeals.find((d) => d.id === nextDealId);
    if (deal?.serviceProduct) {
      const matched = serviceTypes.find(
        (st) => st.toLowerCase() === deal.serviceProduct.trim().toLowerCase()
      );
      if (matched) setServiceType(matched);
    }
  };

  const focusFirstInvalid = (errors: Record<string, string>) => {
    const firstKey = Object.keys(errors)[0];
    if (!firstKey || !formRef.current) return;
    const target = formRef.current.querySelector<HTMLElement>(
      `[name="${firstKey}"]`
    );
    target?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (!companyId) errors.companyId = 'Please select a client.';
    if (!serviceType) errors.serviceType = 'Service type is required.';
    if (!title.trim()) errors.title = 'Summary is required.';
    if (!description.trim()) errors.description = 'Description is required.';

    if (requestType === 'Issue') {
      if (!category) errors.category = 'Please select a category.';
    } else {
      if (!changeType) errors.changeType = 'Please select a change type.';
      if (neededByDate && neededByDate < getTodayIsoDate()) {
        errors.neededByDate = 'Needed by date cannot be in the past.';
      }
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError('Please fix the highlighted fields.');
      focusFirstInvalid(errors);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setFieldErrors({});

    try {
      const created =
        requestType === 'Issue'
          ? await capaApi.createIssue({
              requestType: 'Issue',
              companyId,
              contactId: contactId || null,
              dealId: dealId || null,
              serviceType,
              category: category as SupportIssueCategory,
              severity,
              affectedUrl: affectedUrl.trim() || null,
              occurredAt: occurredAt ? new Date(occurredAt).toISOString() : null,
              title: title.trim(),
              description: description.trim(),
              channel,
              assignedEmployeeId:
                canAssign && assignedEmployeeId ? assignedEmployeeId : null,
            })
          : await capaApi.createIssue({
              requestType: 'ChangeRequest',
              companyId,
              contactId: contactId || null,
              dealId: dealId || null,
              serviceType,
              changeType: changeType as ChangeRequestType,
              priority,
              neededByDate: neededByDate
                ? new Date(neededByDate).toISOString()
                : null,
              billable,
              estimatedHours:
                estimatedHours.trim() !== '' ? Number(estimatedHours) : null,
              title: title.trim(),
              description: description.trim(),
              channel,
              assignedEmployeeId:
                canAssign && assignedEmployeeId ? assignedEmployeeId : null,
            });

      onCreated(created);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && Array.isArray(err.details)) {
        const mapped: Record<string, string> = {};
        for (const item of err.details as Array<{
          path?: string;
          message?: string;
        }>) {
          if (item.path && item.message) {
            mapped[item.path] = item.message;
          }
        }
        if (Object.keys(mapped).length > 0) {
          setFieldErrors(mapped);
          focusFirstInvalid(mapped);
        }
      }
      setFormError(extractErrorMessage(err, 'Failed to submit request.'));
    } finally {
      setSubmitting(false);
    }
  };

  const isIssue = requestType === 'Issue';
  const hasSimilarMatches =
    isIssue && similar && (similar.issues.length > 0 || similar.capas.length > 0);

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      ariaLabel={isIssue ? 'New Issue' : 'New Change Request'}
      maxWidthClassName="max-w-2xl"
      panelClassName="flex max-h-[90vh] flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xl"
      isSubmitting={submitting}
    >
      {/* Sticky Header */}
      <div className="shrink-0 border-b border-[var(--border)] bg-[var(--surface)] px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {isIssue ? 'New Issue' : 'New Change Request'}
          </h2>

          {/* Segmented Control */}
          <div
            role="radiogroup"
            aria-label="Request Type"
            className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5"
          >
            {(
              [
                { value: 'Issue', label: 'Issue' },
                { value: 'ChangeRequest', label: 'Change Request' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={requestType === opt.value}
                onClick={() => handleTypeSwitch(opt.value)}
                className={`rounded px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  requestType === opt.value
                    ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Scrollable Body */}
      <form
        ref={formRef}
        id="request-form"
        onSubmit={handleSubmit}
        noValidate
        className="flex-1 overflow-y-auto px-5 py-4 space-y-5"
      >
        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* Section: Client */}
        <section className="space-y-3">
          <h3 className="border-b border-[var(--border)] pb-1 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Client
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Single searchable Client combobox */}
            <FormField
              htmlFor="req-client-combobox"
              label="Client"
              required
              error={fieldErrors.companyId}
            >
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  id="req-client-combobox"
                  name="companyId"
                  type="text"
                  disabled={isCompanyLocked}
                  value={isCompanyLocked ? companyLabel : companyQuery}
                  onFocus={() => {
                    if (!isCompanyLocked) setCompanyDropdownOpen(true);
                  }}
                  onChange={(e) => {
                    setCompanyQuery(e.target.value);
                    setCompanyId('');
                    setCompanyDropdownOpen(true);
                  }}
                  placeholder="Search and select a client..."
                  autoComplete="off"
                  className={`${INPUT_CLASS} pl-8`}
                />
                {!isCompanyLocked &&
                  companyDropdownOpen &&
                  companyOptions.length > 0 && (
                    <div className="absolute left-0 right-0 z-30 mt-1 max-h-48 overflow-y-auto rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] shadow-lg">
                      {companyOptions.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setCompanyId(c.id);
                            setCompanyLabel(c.companyName);
                            setCompanyQuery(c.companyName);
                            setCompanyDropdownOpen(false);
                            setFieldErrors((prev) => ({
                              ...prev,
                              companyId: '',
                            }));
                          }}
                          className="block w-full px-3 py-2 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                        >
                          {c.companyName}
                        </button>
                      ))}
                    </div>
                  )}
              </div>
            </FormField>

            <FormField
              htmlFor="req-contact"
              label="Contact"
              helperText={!companyId ? 'Select a client first' : undefined}
            >
              <select
                id="req-contact"
                name="contactId"
                disabled={!companyId}
                value={contactId}
                onChange={(e) => setContactId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">None</option>
                {contactOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              htmlFor="req-deal"
              label="Delivered Service"
              helperText={
                companyId && wonDeals.length === 0
                  ? 'No won deals for this client'
                  : 'Selecting a won deal fills Service Type'
              }
            >
              <select
                id="req-deal"
                name="dealId"
                disabled={!companyId || wonDeals.length === 0}
                value={dealId}
                onChange={(e) => handleDealChange(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Select won deal (optional)</option>
                {wonDeals.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.dealName} ({d.serviceProduct})
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              htmlFor="req-service-type"
              label="Service Type"
              required
              error={fieldErrors.serviceType}
            >
              <select
                id="req-service-type"
                name="serviceType"
                value={serviceType}
                onChange={(e) => {
                  setServiceType(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, serviceType: '' }));
                }}
                className={INPUT_CLASS}
              >
                <option value="">Select service type</option>
                {serviceTypes.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
        </section>

        {/* Section: Details */}
        <section className="space-y-3">
          <h3 className="border-b border-[var(--border)] pb-1 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Details
          </h3>

          <FormField
            htmlFor="req-title"
            label={isIssue ? 'Issue summary' : 'Change summary'}
            required
            helperText={
              isIssue
                ? 'Select a category and enter at least 5 characters to check for similar issues across clients.'
                : undefined
            }
            error={fieldErrors.title}
          >
            <input
              id="req-title"
              name="title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setFieldErrors((prev) => ({ ...prev, title: '' }));
              }}
              placeholder={
                isIssue
                  ? 'e.g. Website returning 503 after DNS change'
                  : 'e.g. Update homepage banner and footer phone number'
              }
              className={INPUT_CLASS}
            />
          </FormField>

          {/* Issue-only Similar panel under Title */}
          {isIssue && (similarLoading || hasSimilarMatches) && (
            <div className="space-y-2 rounded-[var(--radius-md)] border border-amber-200 bg-amber-50/60 p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {similarLoading
                    ? 'Checking similar issues & existing CAPAs across clients...'
                    : 'Similar issues / existing CAPAs across clients'}
                </span>
              </div>
              {!similarLoading && similar && similar.capas.length > 0 && (
                <div className="space-y-1">
                  {similar.capas.map((capa) => (
                    <div
                      key={capa.id}
                      className="flex items-center justify-between gap-2 rounded border border-amber-200 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <span className="truncate font-medium text-slate-800">
                        {capa.capaNumber} — {capa.title}
                      </span>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusBadgeClasses(
                          capa.status
                        )}`}
                      >
                        {capa.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {!similarLoading && similar && similar.issues.length > 0 && (
                <div className="space-y-1">
                  {similar.issues.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded border border-amber-200 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-800">
                          {item.issueNumber} — {item.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">
                          Client: {item.companyName}
                          {item.capaNumber ? ` · ${item.capaNumber}` : ''}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${severityBadgeClasses(
                          item.severity
                        )}`}
                      >
                        {item.severity}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Type-specific 2-column block */}
          {isIssue ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                htmlFor="req-category"
                label="Category"
                required
                error={fieldErrors.category}
              >
                <select
                  id="req-category"
                  name="category"
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, category: '' }));
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="">Select category</option>
                  {ISSUE_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField htmlFor="req-severity" label="Severity" required>
                <select
                  id="req-severity"
                  name="severity"
                  value={severity}
                  onChange={(e) =>
                    setSeverity(e.target.value as SupportIssueSeverity)
                  }
                  className={INPUT_CLASS}
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Critical">Critical</option>
                </select>
              </FormField>

              <FormField htmlFor="req-affected-url" label="Affected URL / domain">
                <input
                  id="req-affected-url"
                  name="affectedUrl"
                  type="text"
                  value={affectedUrl}
                  onChange={(e) => setAffectedUrl(e.target.value)}
                  placeholder="https://example.com"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField htmlFor="req-occurred-at" label="Occurred at">
                <input
                  id="req-occurred-at"
                  name="occurredAt"
                  type="date"
                  value={occurredAt}
                  onChange={(e) => setOccurredAt(e.target.value)}
                  className={INPUT_CLASS}
                />
              </FormField>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                htmlFor="req-change-type"
                label="Change Type"
                required
                error={fieldErrors.changeType}
              >
                <select
                  id="req-change-type"
                  name="changeType"
                  value={changeType}
                  onChange={(e) => {
                    setChangeType(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, changeType: '' }));
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="">Select change type</option>
                  {CHANGE_TYPES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField htmlFor="req-priority" label="Priority" required>
                <select
                  id="req-priority"
                  name="priority"
                  value={priority}
                  onChange={(e) =>
                    setPriority(e.target.value as ChangeRequestPriority)
                  }
                  className={INPUT_CLASS}
                >
                  <option value="Low">Low</option>
                  <option value="Normal">Normal</option>
                  <option value="High">High</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </FormField>

              <FormField
                htmlFor="req-needed-by"
                label="Needed by date"
                error={fieldErrors.neededByDate}
              >
                <input
                  id="req-needed-by"
                  name="neededByDate"
                  type="date"
                  min={getTodayIsoDate()}
                  value={neededByDate}
                  onChange={(e) => {
                    setNeededByDate(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, neededByDate: '' }));
                  }}
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField htmlFor="req-estimated-hours" label="Estimated hours">
                <input
                  id="req-estimated-hours"
                  name="estimatedHours"
                  type="number"
                  min={0}
                  step="0.5"
                  value={estimatedHours}
                  onChange={(e) => setEstimatedHours(e.target.value)}
                  placeholder="e.g. 4"
                  className={INPUT_CLASS}
                />
              </FormField>

              <div className="sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
                  <input
                    id="req-billable"
                    name="billable"
                    type="checkbox"
                    checked={billable}
                    onChange={(e) => setBillable(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--border)]"
                  />
                  Billable change request
                </label>
              </div>
            </div>
          )}

          <FormField
            htmlFor="req-description"
            label={
              isIssue
                ? 'What happened, error and impact'
                : 'What should change and why'
            }
            required
            error={fieldErrors.description}
          >
            <textarea
              id="req-description"
              name="description"
              rows={4}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setFieldErrors((prev) => ({ ...prev, description: '' }));
              }}
              placeholder={
                isIssue
                  ? 'Describe the symptoms, error message, and client impact...'
                  : 'Describe the requested change, expected outcome, and business reason...'
              }
              className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </FormField>
        </section>

        {/* Section: Assignment */}
        <section className="space-y-3">
          <h3 className="border-b border-[var(--border)] pb-1 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Assignment
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {canAssign && (
              <FormField htmlFor="req-assignee" label="Assignee">
                <select
                  id="req-assignee"
                  name="assignedEmployeeId"
                  value={assignedEmployeeId}
                  onChange={(e) => setAssignedEmployeeId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="">Unassigned</option>
                  {employeeOptions.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName}
                    </option>
                  ))}
                </select>
              </FormField>
            )}

            <FormField htmlFor="req-channel" label="Channel">
              <select
                id="req-channel"
                name="channel"
                value={channel}
                onChange={(e) =>
                  setChannel(e.target.value as SupportIssueChannel)
                }
                className={INPUT_CLASS}
              >
                <option value="Call">Call</option>
                <option value="Email">Email</option>
                <option value="Meeting">Meeting</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="Portal">Portal</option>
                <option value="Other">Other</option>
              </select>
            </FormField>
          </div>
        </section>
      </form>

      {/* Sticky Footer */}
      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--border)] bg-[var(--surface)] px-5 py-3">
        <Button
          variant="secondary"
          type="button"
          onClick={onClose}
          disabled={submitting}
        >
          Cancel
        </Button>
        <Button
          variant="primary"
          type="submit"
          form="request-form"
          loading={submitting}
        >
          {isIssue ? 'Log Issue' : 'Submit Change Request'}
        </Button>
      </div>
    </Modal>
  );
}
