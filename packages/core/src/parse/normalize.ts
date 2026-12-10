export interface IndexedLine {
  lineNumber: number;
  text: string;
}

export interface NormalizedInput {
  allLines: IndexedLine[];
  activeLines: IndexedLine[];
  runCount: number;
  activeRunScope: "last" | "all";
  runStartLine: number;
  truncatedStartNotice: boolean;
  toolHint?: string;
}

const RESTART_MARKER_PATTERNS: readonly RegExp[] = [
  /^\s*(?:>\s*[^\s]+@\S+\s+(?:dev|start|build)|npm\s+(?:run\s+)?(?:dev|start|build))\b/i,
  /\bnodemon\b.*\brestarting\b/i,
  /^---\s*(?:restarting|new run|booting)\b/i,
  /\b(?:Starting|Booting|Restarting)\b.*(?:server|worker|service|app|instance)\b/i
];

const CUTOFF_START_PATTERNS: readonly RegExp[] = [
  /^\s+at\s+/,
  /^\s*Caused by:/,
  /^\s*\.\.\.\s*\d+\s+more\b/,
  /^\s+File\s+"[^"]+",\s+line\s+\d+/
];

const TRIM_MARKER_PATTERN =
  /^\.\.\.\s*\[\d[\d,]*\s+middle lines omitted during trim\]|earlier lines trimmed to fit/i;

function detectToolHint(lines: readonly IndexedLine[]): string | undefined {
  const sample = lines
    .slice(0, 200)
    .map((l) => l.text)
    .join("\n");

  if (/\bvercel\b/i.test(sample)) return "Vercel Build";
  if (/\brender\b/i.test(sample)) return "Render Deploy";
  if (/npm\s+(?:ERR!|error(?:\s|$))/i.test(sample)) return "npm";
  if (/error TS\d{4}:/i.test(sample)) return "TypeScript";
  if (/Traceback \(most recent call last\):|ModuleNotFoundError:/i.test(sample)) return "Python";
  if (/\bpostgres(?:ql)?\b|\bECONNREFUSED\b.*5432|\b28P01\b|\b42P01\b/i.test(sample)) {
    return "Node.js / PostgreSQL";
  }
  if (/JavaScript heap out of memory|\bEADDRINUSE\b|\bnode:internal\b/i.test(sample)) {
    return "Node.js";
  }
  return undefined;
}

function isRestartMarker(lineText: string): boolean {
  return RESTART_MARKER_PATTERNS.some((pattern) => pattern.test(lineText));
}

export function normalizeLinesForAnalysis(
  scrubbedText: string,
  runScope: "last" | "all" = "last"
): NormalizedInput {
  const rawLines = scrubbedText.length === 0 ? [] : scrubbedText.split("\n");
  const allLines: IndexedLine[] = rawLines.map((text, idx) => ({
    lineNumber: idx + 1,
    text
  }));

  const runStartIndices: number[] = [0];
  for (let i = 1; i < allLines.length; i++) {
    const line = allLines[i];
    if (!line) continue;
    const prevRunStart = runStartIndices[runStartIndices.length - 1] ?? 0;
    if (i - prevRunStart >= 3 && isRestartMarker(line.text)) {
      runStartIndices.push(i);
    }
  }

  const runCount = runStartIndices.length;
  const lastRunStartIndex = runStartIndices[runStartIndices.length - 1] ?? 0;
  const useLastRun = runScope === "last" && runCount > 1;
  const activeLines = useLastRun ? allLines.slice(lastRunStartIndex) : allLines;
  const runStartLine = activeLines[0]?.lineNumber ?? 1;

  const firstNonEmpty = activeLines.find((l) => l.text.trim().length > 0);
  const startsWithMidFrame = firstNonEmpty
    ? CUTOFF_START_PATTERNS.some((pattern) => pattern.test(firstNonEmpty.text))
    : false;
  const hasTrimMarker = activeLines.some((l) => TRIM_MARKER_PATTERN.test(l.text));

  return {
    allLines,
    activeLines,
    runCount,
    activeRunScope: useLastRun ? "last" : "all",
    runStartLine,
    truncatedStartNotice: startsWithMidFrame || hasTrimMarker,
    toolHint: detectToolHint(activeLines)
  };
}
