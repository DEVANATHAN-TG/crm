'use client';

import React, { useSyncExternalStore } from 'react';
import { formatCurrency } from '@/lib/formatters';
import type { ChartDataPoint } from '../types';

const emptySubscribe = () => () => {};

export function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

export const SERIES_COLORS = [
  'var(--chart-1)',
  'var(--chart-6)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-5)',
  'var(--chart-4)',
];

export const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-md)',
  boxShadow: 'var(--shadow-popover)',
  color: 'var(--text-primary)',
  fontSize: '12px',
};

export function formatChartValue(
  value: number,
  valueFormat: 'number' | 'currency' = 'number',
  currencyCode: string = 'INR',
  compact: boolean = false
): string {
  if (valueFormat === 'currency') {
    return formatCurrency(value, currencyCode, compact);
  }
  return value.toLocaleString('en-IN');
}

export function SrOnlyChartTable({
  title,
  points,
  primaryLabel,
  secondaryLabel,
  valueFormat = 'number',
  currencyCode = 'INR',
}: {
  title: string;
  points: ChartDataPoint[];
  primaryLabel: string;
  secondaryLabel?: string;
  valueFormat?: 'number' | 'currency';
  currencyCode?: string;
}) {
  return (
    <div className="relative h-0 w-0 overflow-hidden">
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <thead>
            <tr>
              <th scope="col">Category</th>
              <th scope="col">{primaryLabel}</th>
              {secondaryLabel && <th scope="col">{secondaryLabel}</th>}
            </tr>
          </thead>
          <tbody>
            {points.map((pt) => (
              <tr key={pt.name}>
                <td>{pt.name}</td>
                <td>
                  {formatChartValue(pt.value ?? 0, valueFormat, currencyCode)}
                </td>
                {secondaryLabel && (
                  <td>
                    {formatChartValue(
                      pt.secondaryValue ?? 0,
                      'number',
                      currencyCode
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
