import { matchKnownError } from "../knowledge/knownErrors.js";
import type { LogEvent } from "./grouping.js";

export interface EventSignatureInfo {
  signature: string;
  classKey: string | null;
  knownErrorId?: string;
  isRootCauseLikely: boolean;
}

const LEADING_TS_AND_LEVEL_REGEX =
  /^(?:\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?\s+|\[\d{2}\/[A-Za-z]{3}\/\d{4}:\d{2}:\d{2}:\d{2}(?:\s*[+-]\d{4})?\]\s+|[A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2}\s+|\d{10,13}\s+|\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?\s+)?(?:(?:FATAL|ERROR|WARN(?:ING)?|INFO|DEBUG|TRACE)\s+)?(?:\[[^\]]+\]\s+)?/i;

export function normalizeSignature(headline: string): string {
  let sig = headline.trim().replace(LEADING_TS_AND_LEVEL_REGEX, "");

  // Normalize scrub placeholders [DB_URL_1] -> <DB_URL>
  sig = sig.replace(/\[([A-Z][A-Z0-9_]*)_\d+\]/g, "<$1>");

  // UUIDs and long hex strings -> <ID>
  sig = sig.replace(
    /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
    "<ID>"
  );
  sig = sig.replace(/\b0x[0-9a-f]+\b|\b[0-9a-f]{12,64}\b/gi, "<ID>");

  // IPv4 -> <IP>
  sig = sig.replace(
    /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g,
    "<IP>"
  );

  // Windows & Unix file paths (with optional :line:col) -> <PATH>
  sig = sig.replace(/\b[A-Za-z]:\\[^\s"'()]+/g, "<PATH>");
  sig = sig.replace(/(?:^|[\s("'])\/(?:[\w.-]+\/)+[\w.-]+(?::\d+(?::\d+)?)?/g, " <PATH>");

  // Quoted strings -> <STR>
  sig = sig.replace(/"[^"\r\n]*"/g, "<STR>");
  sig = sig.replace(/'[^'\r\n]*'/g, "<STR>");

  // HTTP dynamic ID segments like /api/cards/abc123 -> keep route prefix, collapse tail IDs
  sig = sig.replace(/\b\d+\b/g, "<NUM>");

  return sig.replace(/\s+/g, " ").trim().slice(0, 180);
}

export function extractClassKey(
  event: LogEvent
): { classKey: string | null; knownErrorId?: string; isRootCauseLikely: boolean } {
  const known = matchKnownError(event.fullText);
  if (known) {
    return {
      classKey: known.classKey,
      knownErrorId: known.id,
      isRootCauseLikely: known.isRootCauseLikely
    };
  }

  const errnoMatch = /\b(E[A-Z]{4,14})\b/.exec(event.fullText);
  if (errnoMatch?.[1]) {
    return { classKey: errnoMatch[1], isRootCauseLikely: true };
  }

  const tsMatch = /\berror\s+(TS\d{4}):/i.exec(event.fullText);
  if (tsMatch?.[1]) {
    return { classKey: tsMatch[1].toUpperCase(), isRootCauseLikely: true };
  }

  if (/->\s*5\d\d\b|HTTP\/\d\.\d"\s+5\d\d\b|\b500 Internal Server Error\b/i.test(event.fullText)) {
    return { classKey: "HTTP_5XX", isRootCauseLikely: false };
  }

  return { classKey: null, isRootCauseLikely: false };
}

export function buildEventSignatureInfo(event: LogEvent): EventSignatureInfo {
  const signature = normalizeSignature(event.headline);
  const { classKey, knownErrorId, isRootCauseLikely } = extractClassKey(event);
  return {
    signature,
    classKey,
    knownErrorId,
    isRootCauseLikely
  };
}
