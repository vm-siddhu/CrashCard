import type { RedactionConfidence, RedactionRange, ScrubResult } from "../types.js";
import {
  LOCAL_HOSTS,
  isExistingLabel,
  isVersionStringContext,
  shouldSkipKeyValue
} from "./allowlist.js";
import { findHighEntropyTokens } from "./entropy.js";
import { LabelRegistry } from "./labels.js";
import {
  DB_URL_SCHEMES,
  EMAIL_REGEX,
  IPV4_REGEX,
  KEY_VALUE_SECRET_REGEX,
  LAYER_A_PATTERNS,
  UNIX_USER_PATH_REGEX,
  URL_WITH_CREDS_REGEX,
  WINDOWS_USER_PATH_REGEX
} from "./patterns.js";

export interface ScrubOptions {
  allowUnmasked?: readonly string[];
  manualMasks?: readonly string[];
  disabledCategories?: readonly string[];
}

export interface DetailedRedactionMatch {
  originalStart: number;
  originalEnd: number;
  scrubbedStart: number;
  scrubbedEnd: number;
  category: string;
  label: string;
  confidence: RedactionConfidence;
}

export interface DetailedScrubResult {
  result: ScrubResult;
  matches: DetailedRedactionMatch[];
}

interface CandidateRange {
  start: number;
  end: number;
  category: string;
  confidence: RedactionConfidence;
  priority: number;
  rawValue: string;
}

function collectLayerACandidates(text: string): CandidateRange[] {
  const candidates: CandidateRange[] = [];

  for (const rule of LAYER_A_PATTERNS) {
    rule.regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = rule.regex.exec(text)) !== null) {
      let start = match.index;
      let rawValue = match[0];

      if (rule.captureGroup !== undefined) {
        const groupValue = match[rule.captureGroup];
        if (!groupValue) continue;
        const offsetInMatch = match[0].indexOf(groupValue);
        if (offsetInMatch < 0) continue;
        start += offsetInMatch;
        rawValue = groupValue;
      }

      if (isExistingLabel(rawValue)) continue;

      candidates.push({
        start,
        end: start + rawValue.length,
        category: rule.category,
        confidence: "certain",
        priority: 5,
        rawValue
      });
    }
  }

  URL_WITH_CREDS_REGEX.lastIndex = 0;
  let urlMatch: RegExpExecArray | null;
  while ((urlMatch = URL_WITH_CREDS_REGEX.exec(text)) !== null) {
    const scheme = (urlMatch[1] ?? "").toLowerCase();
    const creds = urlMatch[2] ?? "";
    const host = urlMatch[3] ?? "";
    if (!creds || !host) continue;

    const isDbScheme = DB_URL_SCHEMES.has(scheme);
    const isHttpScheme = scheme === "http" || scheme === "https";
    if (!isDbScheme && !isHttpScheme) continue;

    if (isExistingLabel(creds) || isExistingLabel(host)) continue;

    const category = isDbScheme ? "DB_URL" : "AUTH_URL";
    const prefixLength = `${urlMatch[1]}://`.length;
    const credsStart = urlMatch.index + prefixLength;
    const normalizedHost = host.replace(/^\[|\]$/g, "").toLowerCase();

    if (LOCAL_HOSTS.has(normalizedHost)) {
      // Preserve scheme, localhost/127.0.0.1/::1, and port; mask only credentials.
      candidates.push({
        start: credsStart,
        end: credsStart + creds.length,
        category,
        confidence: "certain",
        priority: 5,
        rawValue: creds
      });
    } else {
      const span = `${creds}@${host}`;
      candidates.push({
        start: credsStart,
        end: credsStart + span.length,
        category,
        confidence: "certain",
        priority: 5,
        rawValue: span
      });
    }
  }

  return candidates;
}

function collectLayerBAndPiiCandidates(text: string): CandidateRange[] {
  const candidates: CandidateRange[] = [];

  KEY_VALUE_SECRET_REGEX.lastIndex = 0;
  let kvMatch: RegExpExecArray | null;
  while ((kvMatch = KEY_VALUE_SECRET_REGEX.exec(text)) !== null) {
    const doubleQuoted = kvMatch[2];
    const singleQuoted = kvMatch[3];
    const unquoted = kvMatch[4];
    const isQuoted = doubleQuoted !== undefined || singleQuoted !== undefined;
    const rawValue = doubleQuoted ?? singleQuoted ?? unquoted;
    if (rawValue === undefined) continue;
    if (shouldSkipKeyValue(rawValue, isQuoted)) continue;

    const valueOffset = kvMatch[0].lastIndexOf(rawValue);
    if (valueOffset < 0) continue;
    const start = kvMatch.index + valueOffset;

    candidates.push({
      start,
      end: start + rawValue.length,
      category: "SECRET",
      confidence: "certain",
      priority: 4,
      rawValue
    });
  }

  EMAIL_REGEX.lastIndex = 0;
  let emailMatch: RegExpExecArray | null;
  while ((emailMatch = EMAIL_REGEX.exec(text)) !== null) {
    const rawValue = emailMatch[0];
    if (isExistingLabel(rawValue)) continue;
    candidates.push({
      start: emailMatch.index,
      end: emailMatch.index + rawValue.length,
      category: "EMAIL",
      confidence: "certain",
      priority: 4,
      rawValue
    });
  }

  IPV4_REGEX.lastIndex = 0;
  let ipMatch: RegExpExecArray | null;
  while ((ipMatch = IPV4_REGEX.exec(text)) !== null) {
    const rawValue = ipMatch[0];
    const start = ipMatch.index;
    const end = start + rawValue.length;
    if (isVersionStringContext(text, start, end)) continue;

    candidates.push({
      start,
      end,
      category: "IP",
      confidence: "certain",
      priority: 4,
      rawValue
    });
  }

  WINDOWS_USER_PATH_REGEX.lastIndex = 0;
  let winPathMatch: RegExpExecArray | null;
  while ((winPathMatch = WINDOWS_USER_PATH_REGEX.exec(text)) !== null) {
    const userName = winPathMatch[1];
    if (!userName || isExistingLabel(userName)) continue;
    const start = winPathMatch.index + winPathMatch[0].length - 1 - userName.length;
    candidates.push({
      start,
      end: start + userName.length,
      category: "USER",
      confidence: "certain",
      priority: 4,
      rawValue: userName
    });
  }

  UNIX_USER_PATH_REGEX.lastIndex = 0;
  let unixPathMatch: RegExpExecArray | null;
  while ((unixPathMatch = UNIX_USER_PATH_REGEX.exec(text)) !== null) {
    const userName = unixPathMatch[1];
    if (!userName || isExistingLabel(userName)) continue;
    const start = unixPathMatch.index + unixPathMatch[0].length - 1 - userName.length;
    candidates.push({
      start,
      end: start + userName.length,
      category: "USER",
      confidence: "certain",
      priority: 4,
      rawValue: userName
    });
  }

  return candidates;
}

function collectLayerCCandidates(text: string): CandidateRange[] {
  return findHighEntropyTokens(text).map((hit) => ({
    start: hit.start,
    end: hit.end,
    category: "POSSIBLE_SECRET",
    confidence: "possible",
    priority: 1,
    rawValue: hit.value
  }));
}

function collectManualCandidates(text: string, manualMasks: readonly string[]): CandidateRange[] {
  const candidates: CandidateRange[] = [];
  for (const needle of manualMasks) {
    if (needle.length === 0 || isExistingLabel(needle)) continue;
    let searchFrom = 0;
    while (searchFrom < text.length) {
      const idx = text.indexOf(needle, searchFrom);
      if (idx === -1) break;
      candidates.push({
        start: idx,
        end: idx + needle.length,
        category: "MANUAL",
        confidence: "certain",
        priority: 3,
        rawValue: needle
      });
      searchFrom = idx + needle.length;
    }
  }
  return candidates;
}

function resolveOverlaps(candidates: CandidateRange[]): CandidateRange[] {
  // Specific rules (higher priority) beat generic rules; longer span breaks ties.
  const ranked = [...candidates].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    const lenDiff = b.end - b.start - (a.end - a.start);
    if (lenDiff !== 0) return lenDiff;
    return a.start - b.start;
  });

  const accepted: CandidateRange[] = [];
  for (const candidate of ranked) {
    const overlaps = accepted.some(
      (existing) => candidate.start < existing.end && candidate.end > existing.start
    );
    if (!overlaps) {
      accepted.push(candidate);
    }
  }

  accepted.sort((a, b) => a.start - b.start);
  return accepted;
}

export function scrubWithDetails(text: string, options: ScrubOptions = {}): DetailedScrubResult {
  if (text.length === 0) {
    return {
      result: { text: "", redactions: [], counts: {} },
      matches: []
    };
  }

  const allowSet = new Set(options.allowUnmasked ?? []);
  const manualMasks = options.manualMasks ?? [];
  const disabledSet = new Set(options.disabledCategories ?? []);

  const allCandidates = [
    ...collectManualCandidates(text, manualMasks),
    ...collectLayerACandidates(text),
    ...collectLayerBAndPiiCandidates(text),
    ...collectLayerCCandidates(text)
  ].filter(
    (candidate) =>
      candidate.category === "MANUAL" ||
      (!allowSet.has(candidate.rawValue) && !disabledSet.has(candidate.category))
  );

  const resolved = resolveOverlaps(allCandidates);
  const registry = new LabelRegistry();
  const redactions: RedactionRange[] = [];
  const matches: DetailedRedactionMatch[] = [];

  let cursor = 0;
  let output = "";

  for (const item of resolved) {
    output += text.slice(cursor, item.start);
    const label = registry.getOrCreateLabel(item.category, item.rawValue);
    const scrubbedStart = output.length;
    output += label;
    const scrubbedEnd = output.length;

    redactions.push({
      start: scrubbedStart,
      end: scrubbedEnd,
      category: item.category,
      label,
      confidence: item.confidence
    });

    matches.push({
      originalStart: item.start,
      originalEnd: item.end,
      scrubbedStart,
      scrubbedEnd,
      category: item.category,
      label,
      confidence: item.confidence
    });

    cursor = item.end;
  }

  output += text.slice(cursor);

  return {
    result: {
      text: output,
      redactions,
      counts: registry.getCounts()
    },
    matches
  };
}

export function scrub(text: string, options: ScrubOptions = {}): ScrubResult {
  return scrubWithDetails(text, options).result;
}
