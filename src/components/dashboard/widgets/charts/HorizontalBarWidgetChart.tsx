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

interface HorizontalBarWidgetChartProps {
  title: string;
  data: GraphWidgetData;
  currencyCode: string;
}

export function HorizontalBarWidgetChart({
  title,
  data,
  currencyCode,
}: HorizontalBarWidgetChartProps) {
  const isClient = useIsClient();
  const primaryLabel = data.seriesLabels?.primary ?? 'Won Value';

  if (!isClient) {
    return <Skeleton className="h-56 w-full" />;
  }

  return (
    <div>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data.points}
            layout="vertical"
            margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
          >
            <CartesianGrid
              stroke="var(--border)"
              strokeDasharray="3 3"
              horizontal={false}
            />
            <XAxis
              type="number"
              tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
              axisLine={{ stroke: 'var(--border)' }}
              tickLine={false}
              tickFormatter={(v) =>
                formatChartValue(Number(v), data.valueFormat, currencyCode, true)
              }
            />
            <YAxis
              type="category"
              dataKey="name"
              width={110}
              tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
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
              radius={[0, 4, 4, 0]}
              maxBarSize={22}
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
