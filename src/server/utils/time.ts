export interface DayBounds {
  startOfDay: Date;
  endOfDay: Date;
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
  // Truncate input milliseconds to match second-level Intl precision
  const truncatedInput = Math.floor(date.getTime() / 1000) * 1000;
  return asUtc - truncatedInput;
}

export function getDayBoundsInTimeZone(
  timeZone: string,
  referenceDate = new Date()
): DayBounds {
  const tz = timeZone || "UTC";
  const parts = getTimeZoneParts(referenceDate, tz);

  const wallStartUtc = Date.UTC(parts.year, parts.month - 1, parts.day, 0, 0, 0, 0);
  const offsetAtStart = getTimeZoneOffsetMs(new Date(wallStartUtc), tz);
  const startOfDay = new Date(wallStartUtc - offsetAtStart);

  const wallEndUtc = Date.UTC(parts.year, parts.month - 1, parts.day, 23, 59, 59, 999);
  const offsetAtEnd = getTimeZoneOffsetMs(new Date(wallEndUtc), tz);
  const endOfDay = new Date(wallEndUtc - offsetAtEnd);

  return { startOfDay, endOfDay };
}

export function getMonthStartInTimeZone(
  timeZone: string,
  referenceDate = new Date()
): Date {
  const tz = timeZone || "UTC";
  const parts = getTimeZoneParts(referenceDate, tz);
  const wallMonthStartUtc = Date.UTC(parts.year, parts.month - 1, 1, 0, 0, 0, 0);
  const offset = getTimeZoneOffsetMs(new Date(wallMonthStartUtc), tz);
  return new Date(wallMonthStartUtc - offset);
}
