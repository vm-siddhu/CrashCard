import type { Severity } from "../types.js";
import type { ParsedLine } from "./formats.js";
import { assessLineSeverity } from "./severity.js";
import { extractLineTimestamp } from "./timestamps.js";

export interface LogEvent {
  id: string;
  firstLine: number;
  lastLine: number;
  timestamp?: number;
  severity: Severity;
  headline: string;
  fullText: string;
  lines: string[];
  isStrongWarning: boolean;
  isBenignNoise: boolean;
  isGenericSymptom: boolean;
}

const STACK_CONTINUATION_PATTERNS: readonly RegExp[] = [
  /^\s+at\s+/,
  /^\s*Caused by:/,
  /^\s*\.\.\.\s*\d+\s+more\b/,
  /^\s+File\s+"[^"]+",\s+line\s+\d+/,
  /^\s+\d+:\s+0x[0-9a-f]+/i,
  /^\s+[\^~]+$/
];

const ERROR_HEADLINE_NO_TS_REGEX =
  /^(?:Error:|TypeError:|SyntaxError:|ReferenceError:|RangeError:|FATAL ERROR:|panic:)/;

const NPM_ERR_REGEX = /^(?:\d{4}-\d{2}-\d{2}\S*\s+)?(?:ERROR\s+)?npm\s+(?:ERR!|error(?:\s|$))/i;

function isStackContinuation(lineText: string): boolean {
  return STACK_CONTINUATION_PATTERNS.some((p) => p.test(lineText));
}

function isIndentedContinuation(lineText: string): boolean {
  return /^\s{2,}\S/.test(lineText);
}

function mergeSeverity(a: Severity, b: Severity): Severity {
  const rank: Record<Severity, number> = {
    INFO: 0,
    WARN: 1,
    ERROR: 2,
    FATAL: 3
  };
  return rank[b] > rank[a] ? b : a;
}

export function groupLinesIntoEvents(lines: readonly ParsedLine[]): LogEvent[] {
  const events: LogEvent[] = [];
  let current: LogEvent | null = null;
  let inPythonTraceback = false;
  let inNpmErrorBlock = false;

  for (const line of lines) {
    const trimmed = line.rawText.trim();
    if (trimmed.length === 0) {
      inPythonTraceback = false;
      inNpmErrorBlock = false;
      continue;
    }

    const ts = extractLineTimestamp(line);
    const sev = assessLineSeverity(line);
    const isTracebackStart = /Traceback \(most recent call last\):/.test(line.rawText);
    const isNpmErr = NPM_ERR_REGEX.test(line.rawText);

    // 1. Continue Python Traceback until its final unindented Exception line
    if (inPythonTraceback && ts === undefined) {
      if (current) {
        current.lines.push(line.rawText);
        current.fullText += `\n${line.rawText}`;
        current.lastLine = line.lineNumber;
        current.severity = mergeSeverity(current.severity, sev.severity);
        current.isStrongWarning ||= sev.isStrongWarning;

        const isFrameLine =
          /^\s+File\s+"[^"]+",\s+line\s+\d+/.test(line.rawText) ||
          isIndentedContinuation(line.rawText);

        if (!isFrameLine) {
          // Final exception line (e.g. ModuleNotFoundError: No module named 'psycopg2')
          current.headline = line.message.trim();
          current.severity = mergeSeverity(current.severity, "ERROR");
          current.isGenericSymptom = sev.isGenericSymptom;
          inPythonTraceback = false;
        }
        continue;
      }
      inPythonTraceback = false;
    }

    // 2. Group consecutive npm ERR! / npm error lines into a single block
    if (inNpmErrorBlock && isNpmErr && current) {
      current.lines.push(line.rawText);
      current.fullText += `\n${line.rawText}`;
      current.lastLine = line.lineNumber;
      current.severity = mergeSeverity(current.severity, sev.severity);
      if (
        /unable to resolve dependency tree|ERESOLVE|E[A-Z]{3,}/i.test(line.rawText) &&
        /npm\s+(?:ERR!|error)\s+code\b/i.test(current.headline)
      ) {
        current.headline = line.message.trim();
      }
      continue;
    }
    inNpmErrorBlock = false;

    // 3. Attach stack frames or un-timestamped continuation error lines to active event
    const shouldAttachToCurrent =
      current !== null &&
      ts === undefined &&
      (isStackContinuation(line.rawText) ||
        isTracebackStart ||
        ((current.severity === "ERROR" || current.severity === "FATAL") &&
          (ERROR_HEADLINE_NO_TS_REGEX.test(trimmed) || isIndentedContinuation(line.rawText))));

    if (shouldAttachToCurrent && current !== null) {
      current.lines.push(line.rawText);
      current.fullText += `\n${line.rawText}`;
      current.lastLine = line.lineNumber;
      current.severity = mergeSeverity(current.severity, sev.severity);
      current.isStrongWarning ||= sev.isStrongWarning;
      if (ERROR_HEADLINE_NO_TS_REGEX.test(trimmed)) {
        current.headline = line.message.trim();
        current.isGenericSymptom = sev.isGenericSymptom;
      }
      if (isTracebackStart) {
        inPythonTraceback = true;
      }
      continue;
    }

    // 4. Start a new event
    inPythonTraceback = isTracebackStart;
    inNpmErrorBlock = isNpmErr;

    const event: LogEvent = {
      id: `evt-${line.lineNumber}`,
      firstLine: line.lineNumber,
      lastLine: line.lineNumber,
      timestamp: ts,
      severity: sev.severity,
      headline: line.message.trim(),
      fullText: line.rawText,
      lines: [line.rawText],
      isStrongWarning: sev.isStrongWarning,
      isBenignNoise: sev.isBenignNoise,
      isGenericSymptom: sev.isGenericSymptom
    };
    events.push(event);
    current = event;
  }

  return events;
}
