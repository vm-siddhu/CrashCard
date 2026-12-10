import type { IndexedLine } from "./normalize.js";

export interface ParsedLine {
  lineNumber: number;
  rawText: string;
  message: string;
  isJson: boolean;
  jsonTimestamp?: unknown;
  jsonLevel?: string;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function pickFirstString(record: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const val = record[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val;
    }
  }
  return undefined;
}

export function parseStructuredLines(lines: readonly IndexedLine[]): ParsedLine[] {
  return lines.map((line) => {
    const trimmed = line.text.trim();
    if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) {
      return {
        lineNumber: line.lineNumber,
        rawText: line.text,
        message: line.text,
        isJson: false
      };
    }

    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (!isPlainRecord(parsed)) {
        return {
          lineNumber: line.lineNumber,
          rawText: line.text,
          message: line.text,
          isJson: false
        };
      }

      const msg =
        pickFirstString(parsed, ["message", "msg", "err", "error", "detail"]) ?? trimmed;
      const levelRaw = parsed["level"] ?? parsed["severity"] ?? parsed["lvl"];
      const jsonLevel =
        typeof levelRaw === "string"
          ? levelRaw
          : typeof levelRaw === "number"
            ? String(levelRaw)
            : undefined;
      const jsonTimestamp =
        parsed["timestamp"] ?? parsed["time"] ?? parsed["ts"] ?? parsed["@timestamp"];

      return {
        lineNumber: line.lineNumber,
        rawText: line.text,
        message: msg,
        isJson: true,
        jsonTimestamp,
        jsonLevel
      };
    } catch {
      return {
        lineNumber: line.lineNumber,
        rawText: line.text,
        message: line.text,
        isJson: false
      };
    }
  });
}
