import {
  MAX_INPUT_BYTES,
  MAX_INPUT_LINES,
  MAX_SINGLE_LINE_CHARS,
  TRIM_KEEP_HEAD_LINES,
  TRIM_KEEP_TAIL_LINES
} from "../constants.js";

// Matches ANSI CSI/OSC escape sequences (color codes, cursor moves, etc.)
// eslint-disable-next-line no-control-regex
const ANSI_ESCAPE_REGEX = /\x1B(?:\[[0-?]*[ -/]*[@-~]|\][^\x07]*(?:\x07|\x1B\\)|[@-Z\\-_])/g;

export interface InputMetrics {
  byteLength: number;
  lineCount: number;
  exceedsBytes: boolean;
  exceedsLines: boolean;
  looksBinary: boolean;
}

export interface PreprocessedInput {
  text: string;
  truncatedLinesCount: number;
  wasTrimmed: boolean;
}

export function measureUtf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function countLines(text: string): number {
  if (text.length === 0) return 0;
  let count = 1;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      count++;
    }
  }
  return count;
}

export function looksLikeBinaryOrGibberish(text: string): boolean {
  if (text.length === 0) return false;
  const sampleLen = Math.min(text.length, 4000);
  let controlCount = 0;
  for (let i = 0; i < sampleLen; i++) {
    const code = text.charCodeAt(i);
    if (code === 0) return true;
    const isAllowedWhitespace = code === 9 || code === 10 || code === 13;
    if (code < 32 && !isAllowedWhitespace) {
      controlCount++;
    }
  }
  return controlCount / sampleLen > 0.05;
}

export function measureInput(text: string): InputMetrics {
  const byteLength = measureUtf8Bytes(text);
  const lineCount = countLines(text);
  return {
    byteLength,
    lineCount,
    exceedsBytes: byteLength > MAX_INPUT_BYTES,
    exceedsLines: lineCount > MAX_INPUT_LINES,
    looksBinary: looksLikeBinaryOrGibberish(text)
  };
}

export function trimOversizedInput(text: string): string {
  const normalized = text.replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  let resultLines = lines;

  if (lines.length > TRIM_KEEP_HEAD_LINES + TRIM_KEEP_TAIL_LINES) {
    const head = lines.slice(0, TRIM_KEEP_HEAD_LINES);
    const tail = lines.slice(-TRIM_KEEP_TAIL_LINES);
    const omitted = lines.length - head.length - tail.length;
    resultLines = [
      ...head,
      `... [${omitted.toLocaleString()} middle lines omitted during trim] ...`,
      ...tail
    ];
  }

  let joined = resultLines.join("\n");
  // If still over byte budget (e.g. a few huge lines), keep tail within byte limit.
  while (measureUtf8Bytes(joined) > MAX_INPUT_BYTES && resultLines.length > 1) {
    const dropCount = Math.max(1, Math.floor(resultLines.length * 0.1));
    resultLines = resultLines.slice(dropCount);
    joined = `... [earlier lines trimmed to fit 2 MB limit] ...\n${resultLines.join("\n")}`;
  }
  return joined;
}

export function preprocessInput(rawText: string): PreprocessedInput {
  const withoutAnsi = rawText.replace(ANSI_ESCAPE_REGEX, "");
  const normalizedLines = withoutAnsi.replace(/\r\n?/g, "\n").replace(/\t/g, "  ");
  const lines = normalizedLines.split("\n");

  let truncatedLinesCount = 0;
  const processedLines = lines.map((line) => {
    if (line.length <= MAX_SINGLE_LINE_CHARS) {
      return line;
    }
    truncatedLinesCount++;
    return `${line.slice(0, MAX_SINGLE_LINE_CHARS)}…[truncated]`;
  });

  return {
    text: processedLines.join("\n"),
    truncatedLinesCount,
    wasTrimmed: false
  };
}
