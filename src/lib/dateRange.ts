function getValidTimeZone(timeZone?: string | null): string {
  const candidate = timeZone?.trim() || 'UTC';
  try {
    Intl.DateTimeFormat(undefined, { timeZone: candidate });
    return candidate;
  } catch {
    return 'UTC';
  }
}

/**
 * Returns the default date range (`YYYY-MM-DD` month start -> today)
 * evaluated in the workspace time zone.
 */
export function getWorkspaceDefaultDateRange(
  timeZone?: string | null,
  now = new Date()
): { dateFrom: string; dateTo: string } {
  const tz = getValidTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') {
      map[p.type] = p.value;
    }
  }

  const y = map.year ?? String(now.getUTCFullYear()).padStart(4, '0');
  const m = map.month ?? String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = map.day ?? String(now.getUTCDate()).padStart(2, '0');

  return {
    dateFrom: `${y}-${m}-01`,
    dateTo: `${y}-${m}-${d}`,
  };
}

export function getWorkspaceTodayString(
  timeZone?: string | null,
  now = new Date()
): string {
  const tz = getValidTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const y = map.year ?? String(now.getUTCFullYear()).padStart(4, '0');
  const m = map.month ?? String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = map.day ?? String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateString(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  const yy = String(dt.getUTCFullYear()).padStart(4, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export interface DateRangePreset {
  id: 'today' | 'yesterday' | 'last7' | 'thisMonth' | 'last30';
  label: string;
  dateFrom: string;
  dateTo: string;
}

export function getDateRangePresets(
  timeZone?: string | null,
  now = new Date()
): DateRangePreset[] {
  const today = getWorkspaceTodayString(timeZone, now);
  const yesterday = shiftDateString(today, -1);
  const monthStart = `${today.slice(0, 7)}-01`;
  return [
    { id: 'today', label: 'Today', dateFrom: today, dateTo: today },
    { id: 'yesterday', label: 'Yesterday', dateFrom: yesterday, dateTo: yesterday },
    {
      id: 'last7',
      label: 'Last 7 days',
      dateFrom: shiftDateString(today, -6),
      dateTo: today,
    },
    { id: 'thisMonth', label: 'This month', dateFrom: monthStart, dateTo: today },
    {
      id: 'last30',
      label: 'Last 30 days',
      dateFrom: shiftDateString(today, -29),
      dateTo: today,
    },
  ];
}

export function formatDateRangeLabel(
  dateFrom: string,
  dateTo: string,
  timeZone?: string | null,
  now = new Date()
): string {
  const presets = getDateRangePresets(timeZone, now);
  const matched = presets.find(
    (p) => p.dateFrom === dateFrom && p.dateTo === dateTo
  );
  if (matched) return matched.label;

  const fmt = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    if (!y || !m || !d) return s;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    }).format(dt);
  };

  if (dateFrom === dateTo) return fmt(dateFrom);
  return `${fmt(dateFrom)} – ${fmt(dateTo)}`;
}

/**
 * Returns an inline validation error if `dateFrom` is after `dateTo`.
 * Allows any `dateTo >= dateFrom` (including future dates).
 */
export function getDateRangeValidationError(
  dateFrom: string,
  dateTo: string
): string | null {
  if (dateFrom && dateTo && dateFrom > dateTo) {
    return 'To date must be on or after From date.';
  }
  return null;
}
