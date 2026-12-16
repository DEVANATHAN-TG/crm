'use client';

import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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

interface StackedBarWidgetChartProps {
  title: string;
  data: GraphWidgetData;
  currencyCode: string;
}

export function StackedBarWidgetChart({
  title,
  data,
  currencyCode,
}: StackedBarWidgetChartProps) {
  const isClient = useIsClient();
  const primaryLabel = data.seriesLabels?.primary ?? 'Completed';
  const secondaryLabel = data.seriesLabels?.secondary ?? 'Overdue';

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
              width={36}
              allowDecimals={false}
            />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              cursor={{ fill: 'var(--surface-subtle)', opacity: 0.6 }}
              formatter={(value, name) => [
                formatChartValue(Number(value ?? 0), 'number', currencyCode),
                String(name),
              ]}
            />
            <Legend
              wrapperStyle={{ fontSize: '12px', color: 'var(--text-secondary)' }}
            />
            <Bar
              dataKey="value"
              name={primaryLabel}
              stackId="tasks"
              fill="var(--accent)"
              radius={[0, 0, 0, 0]}
              maxBarSize={36}
            />
            <Bar
              dataKey="secondaryValue"
              name={secondaryLabel}
              stackId="tasks"
              fill="var(--chart-6)"
              radius={[4, 4, 0, 0]}
              maxBarSize={36}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <SrOnlyChartTable
        title={title}
        points={data.points}
        primaryLabel={primaryLabel}
        secondaryLabel={secondaryLabel}
        valueFormat="number"
        currencyCode={currencyCode}
      />
    </div>
  );
}
