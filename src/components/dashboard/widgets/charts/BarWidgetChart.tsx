'use client';

import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Skeleton } from '@/components/ui/Skeleton';
import type { GraphWidgetData } from '../types';
import {
  formatChartValue,
  SrOnlyChartTable,
  TOOLTIP_STYLE,
  useIsClient,
} from './chartShared';

interface BarWidgetChartProps {
  title: string;
  data: GraphWidgetData;
  currencyCode: string;
}

export function BarWidgetChart({
  title,
  data,
  currencyCode,
}: BarWidgetChartProps) {
  const isClient = useIsClient();
  const primaryLabel = data.seriesLabels?.primary ?? 'Value';

  if (!isClient) {
    return <Skeleton className="h-56 w-full" />;
  }

  return (
    <div>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data.points}
            margin={{ top: 8, right: 12, left: 4, bottom: 4 }}
          >
            <CartesianGrid
              stroke="var(--border)"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="name"
              tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
              axisLine={{ stroke: 'var(--border)' }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={data.valueFormat === 'currency' ? 64 : 36}
              tickFormatter={(v) =>
                formatChartValue(Number(v), data.valueFormat, currencyCode, true)
              }
            />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              cursor={{ fill: 'var(--surface-subtle)', opacity: 0.6 }}
              formatter={(value) => [
                formatChartValue(
                  Number(value ?? 0),
                  data.valueFormat,
                  currencyCode
                ),
                primaryLabel,
              ]}
            />
            <Bar
              dataKey="value"
              name={primaryLabel}
              fill="var(--accent)"
              radius={[4, 4, 0, 0]}
              maxBarSize={40}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <SrOnlyChartTable
        title={title}
        points={data.points}
        primaryLabel={primaryLabel}
        valueFormat={data.valueFormat}
        currencyCode={currencyCode}
      />
    </div>
  );
}
