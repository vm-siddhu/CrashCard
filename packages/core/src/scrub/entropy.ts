import { ENTROPY_MIN_LENGTH, ENTROPY_THRESHOLD } from "../constants.js";
import {
  isBundlerChunkToken,
  isExistingLabel,
  isGitShaInContext,
  isHarmlessCodeIdentifier,
  isIntegrityHashContext,
  isUuid
} from "./allowlist.js";

const ENTROPY_CANDIDATE_REGEX = /[A-Za-z0-9_+/-]{20,}={0,2}/g;

export interface EntropyHit {
  start: number;
  end: number;
  value: string;
  entropy: number;
}

export function calculateShannonEntropy(value: string): number {
  if (value.length === 0) return 0;
  const freq = new Map<string, number>();
  for (let i = 0; i < value.length; i++) {
    const ch = value[i] ?? "";
    freq.set(ch, (freq.get(ch) ?? 0) + 1);
  }

  let entropy = 0;
  for (const count of freq.values()) {
    const p = count / value.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

export function findHighEntropyTokens(text: string): EntropyHit[] {
  const hits: EntropyHit[] = [];
  ENTROPY_CANDIDATE_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = ENTROPY_CANDIDATE_REGEX.exec(text)) !== null) {
    const value = match[0];
    const start = match.index;
    const end = start + value.length;

    if (value.length < ENTROPY_MIN_LENGTH) continue;

    // Skip if this token is inside an existing [LABEL_n]
    const prev = start > 0 ? text[start - 1] : "";
    const next = end < text.length ? text[end] : "";
    if (prev === "[" && next === "]" && isExistingLabel(`[${value}]`)) {
      continue;
    }

    if (isUuid(value)) continue;
    if (isGitShaInContext(value, text, start)) continue;
    if (isIntegrityHashContext(text, start)) continue;
    if (isBundlerChunkToken(text, start, end)) continue;
    if (isHarmlessCodeIdentifier(value, text, start, end)) continue;

    // Avoid masking pure repeated characters or simple numeric timestamps
    if (/^\d+$/.test(value)) continue;

    const entropy = calculateShannonEntropy(value);
    if (entropy >= ENTROPY_THRESHOLD) {
      hits.push({ start, end, value, entropy });
    }
  }

  return hits;
}
