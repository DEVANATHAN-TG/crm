/**
 * Workspace-aware formatting helpers for ISO 4217 currencies and IANA timezones.
 * Reflects Rev. 4 Multi-Tenant Workspace Locale settings (default: INR, Asia/Kolkata).
 */

const CURRENCY_LOCALE_MAP: Record<string, string> = {
  INR: 'en-IN',
  USD: 'en-US',
  EUR: 'en-IE',
  GBP: 'en-GB',
  AED: 'en-AE',
  SGD: 'en-SG',
  AUD: 'en-AU',
};

/**
 * Formats a numeric amount in the workspace's ISO 4217 currency.
 */
export function formatCurrency(
  amount: number,
  currencyCode: string = 'INR',
  compact: boolean = false
): string {
  const safeCurrency = currencyCode || 'INR';
  const locale = CURRENCY_LOCALE_MAP[safeCurrency] ?? 'en-US';

  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: safeCurrency,
      notation: compact ? 'compact' : 'standard',
      maximumFractionDigits: compact ? 1 : 0,
    }).format(amount);
  } catch {
    return `${safeCurrency} ${amount.toLocaleString('en-US')}`;
  }
}

/**
 * Formats an ISO timestamp in the workspace's IANA timezone (e.g. Asia/Kolkata).
 */
export function formatDateTime(
  isoString: string | undefined,
  timeZone: string = 'Asia/Kolkata',
  options?: Intl.DateTimeFormatOptions
): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      ...options,
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

/**
 * Formats only the calendar date in the workspace's IANA timezone.
 */
export function formatDate(
  isoString: string | undefined,
  timeZone: string = 'Asia/Kolkata'
): string {
  return formatDateTime(isoString, timeZone, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: undefined,
    minute: undefined,
    hour12: undefined,
  });
}

/**
 * Formats only the time of day in the workspace's IANA timezone.
 */
export function formatTime(
  isoString: string | undefined,
  timeZone: string = 'Asia/Kolkata'
): string {
  return formatDateTime(isoString, timeZone, {
    day: undefined,
    month: undefined,
    year: undefined,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

/**
 * Returns a concise relative time label (e.g., "12m ago", "2d ago").
 * Pass `nowMs` from client-mount state to keep prerendering deterministic.
 */
export function formatRelativeTime(
  isoString: string | undefined,
  timeZone: string = 'Asia/Kolkata',
  nowMs?: number | null
): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  if (nowMs == null) return formatDate(isoString, timeZone);

  const diffMs = nowMs - date.getTime();
  if (diffMs < 0) {
    return formatDateTime(isoString, timeZone);
  }

  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return formatDate(isoString, timeZone);
}

/**
 * Checks whether a task due date is in the past and not yet completed/cancelled.
 * Pass `nowMs` from client-mount state to keep prerendering deterministic.
 */
export function isTaskOverdue(
  dueAt: string,
  status: string,
  nowMs?: number | null
): boolean {
  if (status === 'Completed' || status === 'Cancelled') return false;
  if (nowMs == null) return false;
  const dueDate = new Date(dueAt);
  if (Number.isNaN(dueDate.getTime())) return false;
  return dueDate.getTime() < nowMs;
}

/**
 * Formats an ISO UTC timestamp into an HTML `<input type="datetime-local">`
 * string (`YYYY-MM-DDTHH:mm`) evaluated in the workspace's IANA timezone.
 */
export function isoToDateTimeLocalInTimeZone(
  isoString: string | undefined,
  timeZone: string = 'UTC'
): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);

    const get = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((p) => p.type === type)?.value ?? '00';
    const hour = get('hour') === '24' ? '00' : get('hour');
    return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
  } catch {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(
      date.getUTCDate()
    )}T${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
  }
}

/**
 * Converts an HTML `<input type="datetime-local">` string (`YYYY-MM-DDTHH:mm`)
 * interpreted in the given workspace IANA timezone into a UTC ISO string.
 */
export function dateTimeLocalInTimeZoneToIso(
  localValue: string,
  timeZone: string = 'UTC'
): string {
  const match = localValue
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!match) return '';

  const [, y, m, d, h, min] = match;
  const wallAsUtcMs = Date.UTC(
    Number(y),
    Number(m) - 1,
    Number(d),
    Number(h),
    Number(min),
    0,
    0
  );

  try {
    // Compute the timezone offset at the approximate instant via Intl parts
    const tzParts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(new Date(wallAsUtcMs));

    const get = (type: Intl.DateTimeFormatPartTypes) =>
      Number(tzParts.find((p) => p.type === type)?.value ?? 0);
    const tzHour = get('hour') === 24 ? 0 : get('hour');
    const tzAsUtcMs = Date.UTC(
      get('year'),
      get('month') - 1,
      get('day'),
      tzHour,
      get('minute'),
      get('second'),
      0
    );
    const offsetMs = tzAsUtcMs - wallAsUtcMs;
    return new Date(wallAsUtcMs - offsetMs).toISOString();
  } catch {
    return new Date(wallAsUtcMs).toISOString();
  }
}
