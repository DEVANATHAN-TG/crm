'use client';

import React from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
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

interface LineWidgetChartProps {
  title: string;
  data: GraphWidgetData;
  currencyCode: string;
}

export function LineWidgetChart({
  title,
  data,
  currencyCode,
}: LineWidgetChartProps) {
  const isClient = useIsClient();
  const primaryLabel = data.seriesLabels?.primary ?? 'Revenue';

  if (!isClient) {
    return <Skeleton className="h-56 w-full" />;
  }

  return (
    <div>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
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
              width={64}
              tickFormatter={(v) =>
                formatChartValue(Number(v), data.valueFormat, currencyCode, true)
              }
            />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              formatter={(value) => [
                formatChartValue(
                  Number(value ?? 0),
                  data.valueFormat,
                  currencyCode
                ),
                primaryLabel,
              ]}
            />
            <Line
              type="monotone"
              dataKey="value"
              name={primaryLabel}
              stroke="var(--accent)"
              strokeWidth={2}
              dot={{ r: 3, fill: 'var(--accent)', strokeWidth: 0 }}
              activeDot={{ r: 5, fill: 'var(--accent)' }}
            />
          </LineChart>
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
