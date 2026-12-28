'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import {
  Archive,
  ArrowRight,
  Building2,
  Calendar,
  Edit3,
  ExternalLink,
  RotateCcw,
} from 'lucide-react';
import { Deal, StageCategory } from '@/types/crm';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { PopoverMenuItem, RowActionsMenu, getInitials } from '@/components/ui';

export interface CompactDealCardProps {
  deal: Deal;
  stageCategory: StageCategory;
  stages: Array<{ id: string; stageName: string; stageCategory: StageCategory }>;
  ownerName: string;
  currencyCode: string;
  timeZone: string;
  canEdit: boolean;
  canDelete: boolean;
  isPreview?: boolean;
  onMoveToStage: (deal: Deal, targetStageId: string) => void;
  onEdit: (deal: Deal) => void;
  onArchiveToggle: (deal: Deal) => void;
}

function getDateUrgency(
  isoDate: string | undefined,
  timeZone: string
): 'overdue' | 'soon' | 'normal' {
  if (!isoDate) return 'normal';
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return 'normal';

  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const todayStr = fmt.format(new Date());
  const targetStr = fmt.format(target);

  if (targetStr < todayStr) return 'overdue';

  const todayMs = Date.parse(`${todayStr}T00:00:00Z`);
  const targetMs = Date.parse(`${targetStr}T00:00:00Z`);
  const diffDays = Math.round((targetMs - todayMs) / 86_400_000);
  if (diffDays >= 0 && diffDays <= 7) return 'soon';
  return 'normal';
}

export function formatDealCompanyLabel(deal: Deal): string {
  if (!deal.companyName) return 'Unknown Company';
  return deal.companyIsArchived
    ? `${deal.companyName} (archived)`
    : deal.companyName;
}

export function CompactDealCard({
  deal,
  stageCategory,
  stages,
  ownerName,
  currencyCode,
  timeZone,
  canEdit,
  canDelete,
  isPreview = false,
  onMoveToStage,
  onEdit,
  onArchiveToggle,
}: CompactDealCardProps) {
  const router = useRouter();
  const isClosed = stageCategory === 'Won' || stageCategory === 'Lost';
  const companyLabel = formatDealCompanyLabel(deal);
  const firstName = ownerName.split(/\s+/)[0] || ownerName;
  const urgency = !isClosed ? getDateUrgency(deal.expectedClosingDate, timeZone) : 'normal';

  const menuItems: PopoverMenuItem[] = [
    {
      id: 'view',
      label: 'View Deal 360°',
      icon: <ExternalLink className="h-3.5 w-3.5" />,
    },
  ];

  if (canEdit && !deal.isArchived) {
    menuItems.push({
      id: 'edit',
      label: 'Edit Deal',
      icon: <Edit3 className="h-3.5 w-3.5" />,
    });
    for (const s of stages) {
      if (s.id === deal.dealStageId) continue;
      menuItems.push({
        id: `move:${s.id}`,
        label: `Move to ${s.stageName}`,
        icon: <ArrowRight className="h-3.5 w-3.5" />,
      });
    }
  }

  if (canDelete) {
    menuItems.push({
      id: 'archive',
      label: deal.isArchived ? 'Restore Deal' : 'Archive Deal',
      icon: deal.isArchived ? (
        <RotateCcw className="h-3.5 w-3.5" />
      ) : (
        <Archive className="h-3.5 w-3.5" />
      ),
      danger: !deal.isArchived,
    });
  }

  const handleOpen = () => {
    if (!isPreview) router.push(`/deals/${deal.id}`);
  };

  return (
    <div
      role="link"
      tabIndex={isPreview ? -1 : 0}
      aria-label={`${deal.dealName}, ${formatCurrency(deal.dealValue, currencyCode)}, ${companyLabel}`}
      onClick={handleOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleOpen();
        }
      }}
      className="group flex h-[86px] flex-col justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 shadow-xs transition-shadow hover:border-[var(--border-strong)] hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
    >
      {/* Row 1: Deal name | Value + menu */}
      <div className="flex items-center justify-between gap-2">
        <span
          title={deal.dealName}
          className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)]"
        >
          {deal.dealName}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <span className="text-[13px] font-bold tabular-nums text-[var(--text-primary)]">
            {formatCurrency(deal.dealValue, currencyCode)}
          </span>
          {!isPreview && (
            <div
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className="-mr-1.5"
            >
              <RowActionsMenu
                ariaLabel={`Actions for ${deal.dealName}`}
                items={menuItems}
                onSelect={(item) => {
                  if (item.id === 'view') router.push(`/deals/${deal.id}`);
                  else if (item.id === 'edit') onEdit(deal);
                  else if (item.id === 'archive') onArchiveToggle(deal);
                  else if (item.id.startsWith('move:')) {
                    onMoveToStage(deal, item.id.slice(5));
                  }
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Company name */}
      <div className="flex items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
        <Building2 className="h-3 w-3 shrink-0" />
        <span title={companyLabel} className="truncate">
          {companyLabel}
        </span>
      </div>

      {/* Row 3: Owner initials + first name | Date or Won/Lost chip */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent-subtle)] text-[9px] font-semibold text-[var(--accent)]">
            {getInitials(ownerName)}
          </span>
          <span className="truncate text-[11px] text-[var(--text-secondary)]">
            {firstName}
          </span>
        </div>

        {isClosed ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <span
              title={stageCategory === 'Lost' ? deal.lostReason || 'Lost' : 'Won'}
              className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                stageCategory === 'Won'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-rose-50 text-rose-700'
              }`}
            >
              {stageCategory}
            </span>
            {deal.closedAt && (
              <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                {formatDate(deal.closedAt, timeZone)}
              </span>
            )}
          </div>
        ) : deal.expectedClosingDate ? (
          <span
            className={`inline-flex shrink-0 items-center gap-1 text-[11px] tabular-nums ${
              urgency === 'overdue'
                ? 'font-semibold text-rose-600'
                : urgency === 'soon'
                ? 'font-medium text-amber-600'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <Calendar className="h-3 w-3" />
            {urgency === 'overdue'
              ? `Overdue · ${formatDate(deal.expectedClosingDate, timeZone)}`
              : formatDate(deal.expectedClosingDate, timeZone)}
          </span>
        ) : null}
      </div>
    </div>
  );
}
