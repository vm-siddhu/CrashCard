import type { ParsedLine } from "./formats.js";

const ISO_REGEX =
  /\b(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\b/;
const APACHE_REGEX = /\[(\d{2})\/([A-Za-z]{3})\/(\d{4}):(\d{2}:\d{2}:\d{2})\s*([+-]\d{4})?\]/;
const SYSLOG_REGEX = /^([A-Z][a-z]{2})\s+(\d{1,2})\s+(\d{2}:\d{2}:\d{2})\b/;
const EPOCH_MS_REGEX = /^(?:\[)?(\d{13})(?:\])?(?:\s|$)/;
const EPOCH_SEC_REGEX = /^(?:\[)?(\d{10})(?:\.\d+)?(?:\])?(?:\s|$)/;
const TIME_ONLY_REGEX = /^(?:\[)?(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(?:\])?(?:\s|$)/;

const MONTH_INDEX: Record<string, number> = {
  Jan: 0,
  Feb: 1,
  Mar: 2,
  Apr: 3,
  May: 4,
  Jun: 5,
  Jul: 6,
  Aug: 7,
  Sep: 8,
  Oct: 9,
  Nov: 10,
  Dec: 11
};

function parseTimestampFromUnknown(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value > 1e12 ? value : value * 1000;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d{13}$/.test(trimmed)) return Number(trimmed);
    if (/^\d{10}(?:\.\d+)?$/.test(trimmed)) return Math.round(Number(trimmed) * 1000);
    const parsed = Date.parse(trimmed);
    return Number.isNaN(parsed) ? undefined : parsed;
  }
  return undefined;
}

export function extractLineTimestamp(line: ParsedLine): number | undefined {
  if (line.isJson && line.jsonTimestamp !== undefined) {
    const fromJson = parseTimestampFromUnknown(line.jsonTimestamp);
    if (fromJson !== undefined) return fromJson;
  }

  const text = line.rawText.trimStart();

  const isoMatch = ISO_REGEX.exec(text.slice(0, 64));
  if (isoMatch?.[1]) {
    // Trim >3 fractional digits so Date.parse handles 7-digit GitHub Actions timestamps cleanly.
    const normalizedIso = isoMatch[1]
      .replace(" ", "T")
      .replace(/(\.\d{3})\d+/, "$1");
    const parsed = Date.parse(normalizedIso);
    if (!Number.isNaN(parsed)) return parsed;
  }

  const apacheMatch = APACHE_REGEX.exec(text.slice(0, 64));
  if (apacheMatch) {
    const day = Number(apacheMatch[1]);
    const month = MONTH_INDEX[apacheMatch[2] ?? ""];
    const year = Number(apacheMatch[3]);
    const hms = apacheMatch[4];
    if (month !== undefined && hms) {
      const tz = apacheMatch[5] ?? "+0000";
      const parsed = Date.parse(
        `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}T${hms}${tz}`
      );
      if (!Number.isNaN(parsed)) return parsed;
    }
  }

  const syslogMatch = SYSLOG_REGEX.exec(text);
  if (syslogMatch) {
    const month = MONTH_INDEX[syslogMatch[1] ?? ""];
    const day = Number(syslogMatch[2]);
    const hms = syslogMatch[3];
    if (month !== undefined && hms) {
      const year = new Date().getUTCFullYear();
      const parsed = Date.parse(
        `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}T${hms}Z`
      );
      if (!Number.isNaN(parsed)) return parsed;
    }
  }

  const epochMsMatch = EPOCH_MS_REGEX.exec(text);
  if (epochMsMatch?.[1]) {
    return Number(epochMsMatch[1]);
  }

  const epochSecMatch = EPOCH_SEC_REGEX.exec(text);
  if (epochSecMatch?.[1]) {
    return Number(epochSecMatch[1]) * 1000;
  }

  const timeOnlyMatch = TIME_ONLY_REGEX.exec(text);
  if (timeOnlyMatch) {
    const hh = Number(timeOnlyMatch[1]);
    const mm = Number(timeOnlyMatch[2]);
    const ss = Number(timeOnlyMatch[3]);
    const ms = Number((timeOnlyMatch[4] ?? "0").padEnd(3, "0"));
    if (hh < 24 && mm < 60 && ss < 60) {
      return Date.UTC(2026, 0, 1, hh, mm, ss, ms);
    }
  }

  return undefined;
}

export function shouldUseLineOrderFallback(timestamps: readonly (number | undefined)[]): boolean {
  const valid = timestamps.filter((ts): ts is number => ts !== undefined);
  if (valid.length < 2) return true;
  if (timestamps.length > 0 && valid.length / timestamps.length < 0.35) return true;

  // Detect strictly distinct range of timestamps; if all timestamps are identical, fallback is clearer.
  const minTs = Math.min(...valid);
  const maxTs = Math.max(...valid);
  if (maxTs === minTs && valid.length < timestamps.length) {
    return true;
  }
  return false;
}
