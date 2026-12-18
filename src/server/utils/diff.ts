function normalizeValue(val: unknown): unknown {
  if (val instanceof Date) {
    return val.toISOString();
  }
  if (
    typeof val === "object" &&
    val !== null &&
    "_bsontype" in val
  ) {
    return String(val);
  }
  return val;
}

function areValuesEqual(a: unknown, b: unknown): boolean {
  const normA = normalizeValue(a);
  const normB = normalizeValue(b);

  if (normA === normB) return true;
  if (normA == null && normB == null) return true;
  if (typeof normA !== typeof normB) return false;

  if (typeof normA === "object" && normA !== null && normB !== null) {
    return JSON.stringify(normA) === JSON.stringify(normB);
  }

  return false;
}

export interface DiffResult<T> {
  previousValue: Partial<T>;
  newValue: Partial<T>;
}

export function buildDiff<T extends Record<string, unknown>>(
  before: T,
  after: T,
  fields: (keyof T)[]
): DiffResult<T> {
  const previousValue: Partial<T> = {};
  const newValue: Partial<T> = {};

  for (const field of fields) {
    const beforeVal = before[field];
    const afterVal = after[field];

    if (!areValuesEqual(beforeVal, afterVal)) {
      previousValue[field] = beforeVal;
      newValue[field] = afterVal;
    }
  }

  return { previousValue, newValue };
}
