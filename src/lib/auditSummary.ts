import { formatCurrency, formatDateTime } from '@/lib/formatters';

const OBJECT_ID_REGEX = /^[a-f0-9]{24}$/i;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

const FIELD_LABELS: Record<string, string> = {
  leadStatus: 'Lead status',
  leadSource: 'Lead source',
  dealValue: 'Deal value',
  closureStatus: 'Status',
  assignedEmployeeId: 'Assigned to',
  companyName: 'Company',
  slug: 'Workspace ID',
  preset: 'Permissions preset applied',
  lostReason: 'Lost reason',
  dealStageId: 'Stage',
  pipelineId: 'Pipeline',
  expectedClosingDate: 'Expected close',
  closedAt: 'Closed at',
  dueAt: 'Due at',
  remindAt: 'Reminder',
  priority: 'Priority',
  status: 'Status',
  fullName: 'Name',
  email: 'Email',
  emailAddress: 'Email',
  phone: 'Phone',
  phoneNumber: 'Phone',
  serviceInterested: 'Service',
  serviceProduct: 'Service/Product',
  isArchived: 'Archived',
  supervisorEmployeeId: 'Reporting manager',
  accountStatus: 'Account status',
  currencyCode: 'Currency',
  timeZone: 'Time zone',
  stageName: 'Stage',
  pipelineName: 'Pipeline',
  taskTitle: 'Task',
  designation: 'Designation',
  department: 'Department',
};

const PRESET_LABELS: Record<string, string> = {
  INSIDE_SALES: 'Inside Sales',
  SALES_MANAGER: 'Sales Manager',
  LEAD_QUALIFIER: 'Lead Qualifier',
  MARKETING_ANALYST: 'Marketing Analyst',
  READ_ONLY: 'Read Only',
};

const CURRENCY_FIELDS = new Set(['dealValue', 'wonRevenue', 'openPipelineValue']);
const DATE_FIELDS = new Set([
  'closedAt',
  'expectedClosingDate',
  'dueAt',
  'remindAt',
  'convertedAt',
  'activatedAt',
]);

function tryParseJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    try {
      return JSON.parse(trimmed) as unknown;
    } catch {
      return value;
    }
  }
  return value;
}

function truncateText(text: string, maxLen = 80): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

function humanizeKey(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function formatScalarValue(
  key: string,
  val: unknown,
  currencyCode: string,
  timeZone?: string
): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';

  if (key === 'preset' && typeof val === 'string' && PRESET_LABELS[val]) {
    return PRESET_LABELS[val];
  }

  if (CURRENCY_FIELDS.has(key)) {
    const num = typeof val === 'number' ? val : Number(val);
    if (!Number.isNaN(num)) {
      return formatCurrency(num, currencyCode);
    }
  }

  if (typeof val === 'string') {
    if (OBJECT_ID_REGEX.test(val)) {
      return '(changed)';
    }
    if (DATE_FIELDS.has(key) || ISO_DATE_REGEX.test(val)) {
      const formatted = formatDateTime(val, timeZone);
      if (formatted && formatted !== '—') return formatted;
    }
    return truncateText(val);
  }

  if (typeof val === 'number') {
    return String(val);
  }

  if (Array.isArray(val)) {
    return truncateText(
      val
        .map((item) =>
          typeof item === 'string' && OBJECT_ID_REGEX.test(item)
            ? '(item)'
            : String(item)
        )
        .join(', ')
    );
  }

  if (typeof val === 'object') {
    const entries = Object.entries(val as Record<string, unknown>);
    return truncateText(
      entries
        .map(
          ([k, v]) =>
            `${humanizeKey(k)}: ${formatScalarValue(k, v, currencyCode, timeZone)}`
        )
        .join(', ')
    );
  }

  return truncateText(String(val));
}

export interface FormatChangeSummaryInput {
  actionType?: string;
  previousValue?: unknown;
  newValue?: unknown;
  currencyCode?: string;
  timeZone?: string;
}

export function formatChangeSummary({
  actionType,
  previousValue,
  newValue,
  currencyCode = 'INR',
  timeZone,
}: FormatChangeSummaryInput): string {
  const prevParsed = tryParseJson(previousValue);
  const nextParsed = tryParseJson(newValue);

  if (
    (prevParsed === null || prevParsed === undefined || prevParsed === '') &&
    (nextParsed === null || nextParsed === undefined || nextParsed === '')
  ) {
    return actionType ? actionType.replace(/_/g, ' ') : '—';
  }

  if (
    nextParsed &&
    typeof nextParsed === 'object' &&
    !Array.isArray(nextParsed)
  ) {
    const nextObj = nextParsed as Record<string, unknown>;
    const prevObj =
      prevParsed && typeof prevParsed === 'object' && !Array.isArray(prevParsed)
        ? (prevParsed as Record<string, unknown>)
        : null;

    const parts: string[] = [];
    for (const [key, nextVal] of Object.entries(nextObj)) {
      if (nextVal === undefined) continue;
      const label = humanizeKey(key);
      const formattedNext = formatScalarValue(key, nextVal, currencyCode, timeZone);

      if (prevObj && key in prevObj && prevObj[key] !== undefined) {
        const formattedPrev = formatScalarValue(
          key,
          prevObj[key],
          currencyCode,
          timeZone
        );
        if (formattedPrev !== formattedNext) {
          parts.push(`${label}: ${formattedPrev} → ${formattedNext}`);
          continue;
        }
      }
      parts.push(`${label}: ${formattedNext}`);
    }

    if (parts.length > 0) {
      return truncateText(parts.join(' · '), 140);
    }
  }

  if (
    prevParsed !== null &&
    prevParsed !== undefined &&
    nextParsed !== null &&
    nextParsed !== undefined
  ) {
    const prevText = formatScalarValue('', prevParsed, currencyCode, timeZone);
    const nextText = formatScalarValue('', nextParsed, currencyCode, timeZone);
    if (prevText !== nextText) {
      return truncateText(`${prevText} → ${nextText}`, 140);
    }
    return nextText;
  }

  const single = nextParsed ?? prevParsed;
  return formatScalarValue('', single, currencyCode, timeZone);
}
