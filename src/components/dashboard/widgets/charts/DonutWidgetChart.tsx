'use client';

import React from 'react';
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Skeleton } from '@/components/ui/Skeleton';
import type { GraphWidgetData } from '../types';
import {
  formatChartValue,
  SERIES_COLORS,
  SrOnlyChartTable,
  TOOLTIP_STYLE,
  useIsClient,
} from './chartShared';

interface DonutWidgetChartProps {
  title: string;
  data: GraphWidgetData;
  currencyCode: string;
}

export function DonutWidgetChart({
  title,
  data,
  currencyCode,
}: DonutWidgetChartProps) {
  const isClient = useIsClient();
  const primaryLabel = data.seriesLabels?.primary ?? 'Count';

  if (!isClient) {
    return <Skeleton className="h-56 w-full" />;
  }

  return (
    <div>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data.points}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={52}
              outerRadius={80}
              paddingAngle={2}
              stroke="none"
            >
              {data.points.map((entry, idx) => (
                <Cell
                  key={entry.name}
                  fill={SERIES_COLORS[idx % SERIES_COLORS.length]}
                />
              ))}
            </Pie>
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              itemStyle={{ color: 'var(--text-primary)' }}
              formatter={(value) => [
                formatChartValue(
                  Number(value ?? 0),
                  data.valueFormat,
                  currencyCode
                ),
                primaryLabel,
              ]}
            />
            <Legend
              wrapperStyle={{ fontSize: '12px', color: 'var(--text-secondary)' }}
            />
          </PieChart>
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
