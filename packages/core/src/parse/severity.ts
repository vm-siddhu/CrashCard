import type { Severity } from "../types.js";
import type { ParsedLine } from "./formats.js";

export interface SeverityAssessment {
  severity: Severity;
  isStrongWarning: boolean;
  isBenignNoise: boolean;
  isGenericSymptom: boolean;
}

const FATAL_PATTERNS: readonly RegExp[] = [
  /\bFATAL\b/i,
  /\bpanic:/i,
  /\bOOMKilled\b/i,
  /\bSIGKILL\b/,
  /\bKilled\b/,
  /JavaScript heap out of memory/i,
  /Ineffective mark-compacts near heap limit/i,
  /\bexit(?:ed)?\s+(?:with\s+)?(?:code|status)\s*(?:137|139|[1-9]\d*)\b/i
];

const ERROR_PATTERNS: readonly RegExp[] = [
  /\bERROR\b/,
  /\bERR!/,
  /\bnpm\s+(?:ERR!|error(?:\s|$))/i,
  /\b(?:Type|Syntax|Reference|Range|Aggregate|Eval|URI)?Error:/,
  /\bException\b/,
  /Traceback \(most recent call last\):/,
  /\bModuleNotFoundError:/,
  /\bImportError:/,
  /\berror TS\d{4}:/,
  /\bFAILED\b/,
  /✖/,
  /HTTP\/\d\.\d"\s+5\d\d\b/,
  /->\s*5\d\d\b/,
  /\bstatus(?:Code)?[=:\s]+5\d\d\b/i
];

const WARN_PATTERNS: readonly RegExp[] = [/\bWARN(?:ING)?\b/i];

const STRONG_WARNING_KEYWORDS =
  /\b(?:timeout|timed out|retry|retrying|slow query|connection refused|pool|exhausted|high latency|502|503|missing config|deprecated is not)\b/i;

const BENIGN_NOISE_PATTERNS: readonly RegExp[] = [
  /favicon\.ico/i,
  /\bnpm\s+WARN\b/i,
  /\bnpm\s+warn\b/,
  /\bExperimentalWarning\b/i,
  /\bDeprecationWarning\b/i,
  /robots\.txt/i
];

const GENERIC_SYMPTOM_PATTERNS: readonly RegExp[] = [
  /500 Internal Server Error/i,
  /\bdb pool unavailable\b/i,
  /\bupstream request failed\b/i,
  /\bProcess exited with status 1\b/i,
  /\bCommand failed with exit code 1\b/i,
  /\bBuild failed because of/i,
  /\bELIFECYCLE\b/
];

export function assessLineSeverity(line: ParsedLine): SeverityAssessment {
  const combined = line.isJson ? `${line.jsonLevel ?? ""} ${line.message}` : line.rawText;
  const isBenignNoise = BENIGN_NOISE_PATTERNS.some((p) => p.test(combined));
  const isGenericSymptom = GENERIC_SYMPTOM_PATTERNS.some((p) => p.test(combined));

  let severity: Severity = "INFO";

  if (line.jsonLevel) {
    const lvl = line.jsonLevel.toLowerCase();
    if (lvl === "fatal" || lvl === "60" || lvl === "critical") severity = "FATAL";
    else if (lvl === "error" || lvl === "50" || lvl === "err") severity = "ERROR";
    else if (lvl === "warn" || lvl === "warning" || lvl === "40") severity = "WARN";
  }

  if (FATAL_PATTERNS.some((p) => p.test(combined))) {
    severity = "FATAL";
  } else if (severity !== "FATAL" && ERROR_PATTERNS.some((p) => p.test(combined))) {
    severity = "ERROR";
  } else if (severity === "INFO" && WARN_PATTERNS.some((p) => p.test(combined))) {
    severity = "WARN";
  }

  const isStrongWarning =
    severity === "WARN" && !isBenignNoise && STRONG_WARNING_KEYWORDS.test(combined);

  return {
    severity,
    isStrongWarning,
    isBenignNoise,
    isGenericSymptom
  };
}
