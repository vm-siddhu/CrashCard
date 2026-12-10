import type { PatternSummary, TriggerFingerprint } from "./types.js";

const LEADING_PREFIX_REGEX =
  /^(?:\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?\s+|\[\d{2}\/[A-Za-z]{3}\/\d{4}:\d{2}:\d{2}:\d{2}(?:\s*[+-]\d{4})?\]\s+|[A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2}\s+|\d{10,13}\s+|\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?\s+)?(?:(?:FATAL|ERROR|WARN(?:ING)?|INFO|DEBUG|TRACE)\s+)?(?:\[[^\]]+\]\s+)?/i;

const GENERIC_PATTERNS: readonly RegExp[] = [
  /^Error:\s*(?:undefined|null|unknown)?$/i,
  /^(?:Type|Reference|Syntax)?Error:\s*undefined$/i,
  /^(?:HTTP\/\d\.\d\s+)?500(?:\s+Internal Server Error)?$/i,
  /^(?:GET|POST|PUT|PATCH|DELETE)\s+\S+\s*->\s*500\b/i,
  /^Process exited with (?:status|code)\s*1$/i,
  /^Command failed with exit code 1$/i
];

/**
 * Normalizes a trigger sample for exact fingerprinting while preserving
 * quoted module names, env variable names, and identifiers so distinct
 * errors (e.g. missing 'psycopg2' vs missing 'redis') do not collide.
 */
export function buildExactFingerprintBase(sample: string): string {
  let normalized = sample.trim().replace(LEADING_PREFIX_REGEX, "");

  // Collapse indexed scrub labels [DB_URL_1] -> <DB_URL>
  normalized = normalized.replace(/\[([A-Z][A-Z0-9_]*)_\d+\]/g, "<$1>");

  // UUIDs & long hex hashes -> <ID>
  normalized = normalized.replace(
    /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
    "<ID>"
  );
  normalized = normalized.replace(/\b0x[0-9a-f]+\b|\b[0-9a-f]{12,64}\b/gi, "<ID>");

  // IPv4 -> <IP>
  normalized = normalized.replace(
    /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g,
    "<IP>"
  );

  // File paths with line/col -> <PATH>
  normalized = normalized.replace(/\b[A-Za-z]:\\[^\s"'()]+/g, "<PATH>");
  normalized = normalized.replace(/(?:^|[\s("'])\/(?:[\w.-]+\/)+[\w.-]+(?::\d+(?::\d+)?)?/g, " <PATH>");

  // Line/column numbers like (12,5) or :42:11 -> :<NUM>
  normalized = normalized.replace(/\(\d+,\s*\d+\)/g, "(<NUM>,<NUM>)");
  normalized = normalized.replace(/\b\d+\b/g, "<NUM>");

  return normalized.replace(/\s+/g, " ").trim().toLowerCase();
}

export function isLowSpecificityError(
  pattern: Pick<PatternSummary, "sample" | "signature" | "classKey">
): boolean {
  if (pattern.classKey === "HTTP_5XX") return true;

  const strippedSample = pattern.sample.trim().replace(LEADING_PREFIX_REGEX, "").trim();
  if (strippedSample.length < 8) return true;
  if (GENERIC_PATTERNS.some((p) => p.test(strippedSample))) return true;

  const strippedSig = pattern.signature.trim();
  if (strippedSig.length < 10 || GENERIC_PATTERNS.some((p) => p.test(strippedSig))) {
    return true;
  }

  return false;
}

export async function sha256WebCryptoHex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function computeTriggerFingerprint(
  pattern: Pick<PatternSummary, "sample" | "signature" | "classKey">
): Promise<TriggerFingerprint> {
  const base = buildExactFingerprintBase(pattern.sample || pattern.signature);
  const exactKey = await sha256WebCryptoHex(`${pattern.classKey ?? "NONE"}::${base}`);
  const isLowSpecificity = isLowSpecificityError(pattern);

  return {
    exactKey,
    classKey: pattern.classKey,
    isLowSpecificity
  };
}
