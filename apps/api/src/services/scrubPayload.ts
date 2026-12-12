import { scrub } from "@crashcard/core";

function scrubUnknownValue(value: unknown, addedCounts: Record<string, number>): unknown {
  if (typeof value === "string") {
    const scrubbed = scrub(value);
    for (const [category, count] of Object.entries(scrubbed.counts)) {
      if (count > 0) {
        addedCounts[category] = (addedCounts[category] ?? 0) + count;
      }
    }
    return scrubbed.text;
  }

  if (Array.isArray(value)) {
    return value.map((item) => scrubUnknownValue(item, addedCounts));
  }

  if (typeof value === "object" && value !== null) {
    const output: Record<string, unknown> = {};
    for (const [key, fieldValue] of Object.entries(value)) {
      if (fieldValue !== undefined) {
        output[key] = scrubUnknownValue(fieldValue, addedCounts);
      }
    }
    return output;
  }

  return value;
}

export function scrubStringsRecursively<T>(value: T): {
  scrubbed: T;
  addedCounts: Record<string, number>;
} {
  const addedCounts: Record<string, number> = {};
  const scrubbed = scrubUnknownValue(value, addedCounts) as T;
  return { scrubbed, addedCounts };
}
