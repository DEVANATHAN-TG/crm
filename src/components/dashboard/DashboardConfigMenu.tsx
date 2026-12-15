'use client';

import React, { useMemo, useState } from 'react';
import { Check, Plus, RotateCcw, Search } from 'lucide-react';
import {
  DEFAULT_DASHBOARD_CONFIG,
  DashboardKpiKey,
  DashboardSectionKey,
  DashboardViewConfig,
} from '@/store/slices/uiSlice';

interface DashboardConfigMenuProps {
  currentConfig: DashboardViewConfig;
  onChange: (config: DashboardViewConfig) => void;
}

type MenuItem =
  | { group: 'cards'; key: DashboardKpiKey; label: string }
  | { group: 'tables' | 'charts'; key: DashboardSectionKey; label: string };

const MENU_ITEMS: MenuItem[] = [
  { group: 'cards', key: 'totalLeads', label: 'Total Leads' },
  { group: 'cards', key: 'totalDeals', label: 'Total Deals' },
  { group: 'cards', key: 'totalTasks', label: 'Total Tasks' },
  { group: 'cards', key: 'todayTasks', label: "Today's Tasks" },
  { group: 'cards', key: 'totalMeetings', label: 'Total Meetings' },
  { group: 'cards', key: 'todayMeetings', label: "Today's Meetings" },
  { group: 'tables', key: 'leadStatusSummary', label: 'Lead Status Summary' },
  { group: 'tables', key: 'todayFollowUpsTable', label: "Today's Follow-ups" },
  { group: 'tables', key: 'todayTasksTable', label: "Today's Tasks Table" },
  { group: 'tables', key: 'allTasksTable', label: 'All Open Tasks Table' },
  { group: 'tables', key: 'meetingsTable', label: 'My Meetings Table' },
  { group: 'tables', key: 'recentActivities', label: 'Recent Activities' },
  {
    group: 'tables',
    key: 'dealsClosingTable',
    label: 'Deals Closing This Month',
  },
  { group: 'tables', key: 'currentDealsTable', label: 'Current Open Deals' },
  { group: 'tables', key: 'leadConversion', label: 'Lead Conversion' },
  { group: 'charts', key: 'leadSourceChart', label: 'Lead Source' },
  { group: 'charts', key: 'totalRevenueChart', label: 'Total Revenue' },
  { group: 'charts', key: 'monthlySalesChart', label: 'Monthly Sales' },
  {
    group: 'charts',
    key: 'salesPipelineOverview',
    label: 'Sales Pipeline Overview',
  },
];

export function DashboardConfigMenu({
  currentConfig,
  onChange,
}: DashboardConfigMenuProps) {
  const [query, setQuery] = useState('');

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return MENU_ITEMS;
    return MENU_ITEMS.filter((item) => item.label.toLowerCase().includes(q));
  }, [query]);

  const cardItems = filteredItems.filter((i) => i.group === 'cards');
  const tableItems = filteredItems.filter((i) => i.group === 'tables');
  const chartItems = filteredItems.filter((i) => i.group === 'charts');

  const handleToggle = (item: MenuItem) => {
    if (item.group === 'cards') {
      const exists = currentConfig.kpis.includes(item.key);
      onChange({
        ...currentConfig,
        kpis: exists
          ? currentConfig.kpis.filter((k) => k !== item.key)
          : [...currentConfig.kpis, item.key],
      });
    } else {
      const exists = currentConfig.sections.includes(item.key);
      onChange({
        ...currentConfig,
        sections: exists
          ? currentConfig.sections.filter((s) => s !== item.key)
          : [...currentConfig.sections, item.key],
      });
    }
  };

  const isSelected = (item: MenuItem) =>
    item.group === 'cards'
      ? currentConfig.kpis.includes(item.key)
      : currentConfig.sections.includes(item.key);

  const renderListItem = (item: MenuItem) => {
    const selected = isSelected(item);
    return (
      <button
        key={item.key}
        type="button"
        onClick={() => handleToggle(item)}
        className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
          selected
            ? 'bg-indigo-50/70 text-indigo-700'
            : 'text-slate-700 hover:bg-slate-50'
        }`}
      >
        {selected ? (
          <Check className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
        ) : (
          <Plus className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        )}
        <span>{item.label}</span>
      </button>
    );
  };

  return (
    <div className="absolute right-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
        <span className="text-sm font-semibold text-slate-900">
          Dashboard View
        </span>
        <button
          type="button"
          onClick={() => onChange(DEFAULT_DASHBOARD_CONFIG)}
          title="Reset to default"
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        >
          <RotateCcw className="h-3 w-3" />
          Reset
        </button>
      </div>

      {/* Search */}
      <div className="px-3 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 outline-none transition-colors focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      {/* Menu List */}
      <div className="max-h-80 overflow-y-auto px-2 pb-2">
        {filteredItems.length === 0 ? (
          <p className="px-3 py-4 text-center text-xs text-slate-400">
            No matching options
          </p>
        ) : (
          <>
            {cardItems.length > 0 && (
              <div className="py-1">
                <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Summary Cards
                </p>
                {cardItems.map(renderListItem)}
              </div>
            )}

            {tableItems.length > 0 && (
              <div className="border-t border-slate-100 py-1">
                <p className="px-2.5 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Tables
                </p>
                {tableItems.map(renderListItem)}
              </div>
            )}

            {chartItems.length > 0 && (
              <div className="border-t border-slate-100 py-1">
                <p className="px-2.5 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Chart View
                </p>
                {chartItems.map(renderListItem)}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
