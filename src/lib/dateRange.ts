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
