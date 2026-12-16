'use client';

import React from 'react';
import { MoreHorizontal } from 'lucide-react';
import { PopoverMenu, PopoverMenuItem } from './PopoverMenu';

export interface TableColumn<T> {
  key: string;
  header: React.ReactNode;
  align?: 'left' | 'right' | 'center';
  width?: string;
  className?: string;
  headerClassName?: string;
  render: (row: T) => React.ReactNode;
  hideOnMobile?: boolean;
}

export interface RowActionsMenuProps {
  items: PopoverMenuItem[];
  onSelect: (item: PopoverMenuItem) => void;
  ariaLabel?: string;
}

export function RowActionsMenu({
  items,
  onSelect,
  ariaLabel = 'Row actions',
}: RowActionsMenuProps) {
  return (
    <div className="opacity-0 transition-opacity duration-[var(--duration-fast)] group-hover:opacity-100 group-focus-within:opacity-100 focus-within:opacity-100 max-md:opacity-100">
      <PopoverMenu
        align="right"
        widthClassName="w-44"
        items={items}
        onSelect={onSelect}
        ariaLabel={ariaLabel}
        trigger={
          <button
            type="button"
            aria-label={ariaLabel}
            className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition-colors hover:bg-[var(--border)]/60 hover:text-[var(--text-primary)] cursor-pointer"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        }
      />
    </div>
  );
}

export interface TableProps<T> {
  data: T[];
  columns: TableColumn<T>[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  selectedRowId?: string | null;
  stickyHeader?: boolean;
  mobileRender?: (row: T) => React.ReactNode;
  emptyState?: React.ReactNode;
  className?: string;
  maxHeightClassName?: string;
}

const ALIGN_CLASSES: Record<'left' | 'right' | 'center', string> = {
  left: 'text-left',
  right: 'text-right',
  center: 'text-center',
};

export function Table<T>({
  data,
  columns,
  rowKey,
  onRowClick,
  selectedRowId,
  stickyHeader = true,
  mobileRender,
  emptyState,
  className = '',
  maxHeightClassName = '',
}: TableProps<T>) {
  if (data.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  return (
    <div
      className={`overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] ${className}`}
    >
      {/* Desktop Table (>= 768px) */}
      <div className={`hidden md:block overflow-x-auto ${maxHeightClassName}`}>
        <table className="w-full border-collapse text-left text-[13px]">
          <thead
            className={`bg-[var(--surface)] ${
              stickyHeader ? 'sticky top-0 z-10' : ''
            }`}
          >
            <tr className="border-b border-[var(--border)]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  style={col.width ? { width: col.width } : undefined}
                  className={`px-3.5 py-2.5 text-[12px] font-medium uppercase tracking-wider text-[var(--text-muted)] whitespace-nowrap ${
                    ALIGN_CLASSES[col.align ?? 'left']
                  } ${col.headerClassName ?? ''}`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {data.map((row) => {
              const id = rowKey(row);
              const isSelected = selectedRowId === id;

              return (
                <tr
                  key={id}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                  onKeyDown={
                    onRowClick
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onRowClick(row);
                          }
                        }
                      : undefined
                  }
                  className={`group h-[44px] transition-colors duration-[var(--duration-fast)] ${
                    isSelected
                      ? 'bg-[var(--accent-tint)]'
                      : 'hover:bg-[var(--surface-subtle)]'
                  } ${onRowClick ? 'cursor-pointer' : ''}`}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-3.5 py-2 align-middle text-[var(--text-primary)] ${
                        ALIGN_CLASSES[col.align ?? 'left']
                      } ${col.className ?? ''}`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked Cards (< 768px) */}
      <div className="divide-y divide-[var(--border)] md:hidden">
        {data.map((row) => {
          const id = rowKey(row);
          const isSelected = selectedRowId === id;

          if (mobileRender) {
            return (
              <div
                key={id}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`p-3.5 transition-colors duration-[var(--duration-fast)] ${
                  isSelected
                    ? 'bg-[var(--accent-tint)]'
                    : 'hover:bg-[var(--surface-subtle)]'
                } ${onRowClick ? 'cursor-pointer' : ''}`}
              >
                {mobileRender(row)}
              </div>
            );
          }

          const visibleCols = columns.filter((c) => !c.hideOnMobile);
          return (
            <div
              key={id}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={`flex flex-col gap-2 p-3.5 transition-colors duration-[var(--duration-fast)] ${
                isSelected
                  ? 'bg-[var(--accent-tint)]'
                  : 'hover:bg-[var(--surface-subtle)]'
              } ${onRowClick ? 'cursor-pointer' : ''}`}
            >
              {visibleCols.map((col, idx) => (
                <div
                  key={col.key}
                  className="flex items-center justify-between gap-3 text-[13px]"
                >
                  {idx > 0 && (
                    <span className="text-[12px] font-medium text-[var(--text-muted)]">
                      {col.header}
                    </span>
                  )}
                  <div className={idx === 0 ? 'font-medium text-[var(--text-primary)] w-full flex items-center justify-between' : 'text-[var(--text-primary)]'}>
                    {col.render(row)}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
