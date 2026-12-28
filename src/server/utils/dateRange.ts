import { ValidationError } from "@/server/utils/errors";

export interface DateRangeInput {
  dateFrom?: string | null;
  dateTo?: string | null;
}

export interface ParsedDateRange {
  from: Date;
  toExclusive: Date;
  fromLabel: string;
  toLabel: string;
}

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/;

function getValidTimeZone(timeZone?: string | null): string {
  const candidate = timeZone?.trim() || "UTC";
  try {
    Intl.DateTimeFormat(undefined, { timeZone: candidate });
    return candidate;
  } catch {
    return "UTC";
  }
}

function getTimeZoneParts(
  date: Date,
  timeZone: string
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = Number(part.value);
    }
  }

  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = getTimeZoneParts(date, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
    0
  );
  const truncatedInput = Math.floor(date.getTime() / 1000) * 1000;
  return asUtc - truncatedInput;
}

function wallDateToUtcInstant(
  year: number,
  month: number,
  day: number,
  timeZone: string
): Date {
  const wallUtc = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  const offset1 = getTimeZoneOffsetMs(new Date(wallUtc), timeZone);
  const candidate = new Date(wallUtc - offset1);
  const offset2 = getTimeZoneOffsetMs(candidate, timeZone);
  return new Date(wallUtc - offset2);
}

function formatYmdInTimeZone(date: Date, timeZone: string): string {
  const parts = getTimeZoneParts(date, timeZone);
  const y = String(parts.year).padStart(4, "0");
  const m = String(parts.month).padStart(2, "0");
  const d = String(parts.day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseDateOnlyParts(value: string): {
  year: number;
  month: number;
  day: number;
} {
  const match = DATE_ONLY_REGEX.exec(value);
  if (!match) {
    throw new ValidationError("Invalid date format. Expected YYYY-MM-DD or ISO datetime.");
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    throw new ValidationError(`Invalid calendar date: ${value}`);
  }

  return { year, month, day };
}

function parseEndpoint(
  raw: string,
  bound: "from" | "to",
  timeZone: string
): { instant: Date; compareInstant: Date; label: string } {
  const trimmed = raw.trim();

  if (DATE_ONLY_REGEX.test(trimmed)) {
    const { year, month, day } = parseDateOnlyParts(trimmed);
    const startOfDay = wallDateToUtcInstant(year, month, day, timeZone);
    if (bound === "from") {
      return { instant: startOfDay, compareInstant: startOfDay, label: trimmed };
    }
    const nextDayStart = wallDateToUtcInstant(year, month, day + 1, timeZone);
    return { instant: nextDayStart, compareInstant: startOfDay, label: trimmed };
  }

  if (ISO_DATETIME_REGEX.test(trimmed)) {
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      throw new ValidationError(`Invalid datetime: ${trimmed}`);
    }
    const label = formatYmdInTimeZone(parsed, timeZone);
    if (bound === "from") {
      return { instant: parsed, compareInstant: parsed, label };
    }
    return {
      instant: new Date(parsed.getTime() + 1),
      compareInstant: parsed,
      label,
    };
  }

  throw new ValidationError("Invalid dateFrom or dateTo format");
}

/**
 * Parses `dateFrom` / `dateTo` in the workspace time zone and returns an
 * inclusive `from` instant and exclusive `toExclusive` instant for `{ $gte, $lt }` queries.
 */
export function parseDateRange(
  input: DateRangeInput,
  timeZone?: string | null,
  now = new Date()
): ParsedDateRange {
  const tz = getValidTimeZone(timeZone);
  const nowParts = getTimeZoneParts(now, tz);
  const defaultFromLabel = `${String(nowParts.year).padStart(4, "0")}-${String(
    nowParts.month
  ).padStart(2, "0")}-01`;
  const defaultToLabel = `${String(nowParts.year).padStart(4, "0")}-${String(
    nowParts.month
  ).padStart(2, "0")}-${String(nowParts.day).padStart(2, "0")}`;

  const rawFrom = input.dateFrom?.trim() || defaultFromLabel;
  const rawTo = input.dateTo?.trim() || defaultToLabel;

  const parsedFrom = parseEndpoint(rawFrom, "from", tz);
  const parsedTo = parseEndpoint(rawTo, "to", tz);

  if (parsedFrom.compareInstant.getTime() > parsedTo.compareInstant.getTime()) {
    throw new ValidationError("dateFrom must be before or equal to dateTo");
  }

  return {
    from: parsedFrom.instant,
    toExclusive: parsedTo.instant,
    fromLabel: parsedFrom.label,
    toLabel: parsedTo.label,
  };
}
