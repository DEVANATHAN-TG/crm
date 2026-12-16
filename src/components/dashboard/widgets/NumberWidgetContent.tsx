'use client';

import React from 'react';
import type { NumberWidgetData } from './types';

interface NumberWidgetContentProps {
  data: NumberWidgetData;
}

export function NumberWidgetContent({ data }: NumberWidgetContentProps) {
  return (
    <div className="flex flex-col justify-between">
      <p className="text-[28px] font-semibold leading-none tracking-tight tabular-nums text-[var(--text-primary)]">
        {data.value}
      </p>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-xs text-[var(--text-muted)]">{data.label}</span>
        {data.comparison && (
          <span
            className={`text-xs font-medium tabular-nums ${
              data.comparisonPositive === false
                ? 'text-[var(--status-lost)]'
                : 'text-[var(--status-won)]'
            }`}
          >
            {data.comparison}
          </span>
        )}
      </div>
    </div>
  );
}
