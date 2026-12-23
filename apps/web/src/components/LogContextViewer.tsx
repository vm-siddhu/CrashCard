import { ChevronDown, ChevronUp, Crosshair, Search, WrapText } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface LogContextLine {
  lineNumber: number;
  text: string;
}

export interface LogContextViewerProps {
  contextLines: readonly LogContextLine[];
  triggerLine: number;
  className?: string;
}

const MASK_TOKEN_RE = /(\[[A-Z][A-Z0-9_]*_\d+\])/g;
const SEVERITIES = ["All", "FATAL", "ERROR", "WARN", "INFO"] as const;

function lineMatchesSeverity(text: string, severity: string): boolean {
  if (severity === "All") return true;
  if (severity === "WARN") return /\bWARN(?:ING)?\b/i.test(text);
  if (severity === "ERROR") return /\bERROR\b|\bERR!\b|\bException\b|\bTypeError\b/i.test(text);
  return new RegExp(`\\b${severity}\\b`, "i").test(text);
}

function renderLineTokens(
  text: string,
  showTags: boolean,
  selectedToken: string | null,
  onToggleToken: (token: string) => void
) {
  if (!showTags) return <span>{text}</span>;
  const parts = text.split(MASK_TOKEN_RE);
  return parts.map((part, idx) => {
    if (!/^\[[A-Z][A-Z0-9_]*_\d+\]$/.test(part)) return <span key={idx}>{part}</span>;
    const isSelected = selectedToken === part;
    return (
      <button
        key={`${part}-${idx}`}
        type="button"
        onClick={() => onToggleToken(part)}
        title="Redacted by Privacy Shield — click to inspect category"
        className={`mx-0.5 inline rounded border px-1 py-0 text-[11px] font-medium transition-colors ${
          isSelected
            ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]"
            : "border-zinc-700 bg-zinc-800 text-zinc-100 hover:border-[var(--accent)]"
        }`}
      >
        {part}
      </button>
    );
  });
}

export function LogContextViewer({ contextLines, triggerLine, className }: LogContextViewerProps) {
  const [selectedToken, setSelectedToken] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [severity, setSeverity] = useState<string>("All");
  const [wrapLines, setWrapLines] = useState(true);
  const [showTags, setShowTags] = useState(true);
  const [matchCursor, setMatchCursor] = useState(0);
  const [pulseTrigger, setPulseTrigger] = useState(false);
  const lineRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const visibleLines = useMemo(
    () => contextLines.filter((l) => lineMatchesSeverity(l.text, severity)),
    [contextLines, severity]
  );

  const matchingLineNumbers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return visibleLines.filter((l) => l.text.toLowerCase().includes(q)).map((l) => l.lineNumber);
  }, [visibleLines, query]);

  function jumpToLine(lineNumber: number) {
    const el = lineRefs.current[lineNumber];
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function stepMatch(delta: number) {
    if (matchingLineNumbers.length === 0) return;
    const nextIdx = (matchCursor + delta + matchingLineNumbers.length) % matchingLineNumbers.length;
    setMatchCursor(nextIdx);
    jumpToLine(matchingLineNumbers[nextIdx]!);
  }

  function handleJumpToRootCause() {
    setSeverity("All");
    setQuery("");
    setPulseTrigger(true);
    setTimeout(() => jumpToLine(triggerLine), 20);
    setTimeout(() => setPulseTrigger(false), 1600);
  }

  const activeMatchLine = matchingLineNumbers[matchCursor % Math.max(1, matchingLineNumbers.length)];

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--muted)] p-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-[var(--muted-foreground)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setMatchCursor(0); }}
              placeholder="Search lines..."
              className="h-7 w-40 rounded border border-[var(--border)] bg-[var(--background)] pl-7 pr-2 text-xs focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          {query.trim() && (
            <div className="flex items-center gap-1">
              <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
                {matchingLineNumbers.length > 0 ? `${(matchCursor % matchingLineNumbers.length) + 1}/${matchingLineNumbers.length}` : "0 matches"}
              </span>
              <button type="button" onClick={() => stepMatch(-1)} aria-label="Previous match" className="rounded border border-[var(--border)] bg-[var(--background)] p-1 hover:border-[var(--accent)]">
                <ChevronUp className="h-3 w-3" />
              </button>
              <button type="button" onClick={() => stepMatch(1)} aria-label="Next match" className="rounded border border-[var(--border)] bg-[var(--background)] p-1 hover:border-[var(--accent)]">
                <ChevronDown className="h-3 w-3" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1 pl-1">
            {SEVERITIES.map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverity(sev)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                  severity === sev
                    ? "bg-[var(--accent)] text-[var(--accent-foreground)]"
                    : "border border-[var(--border)] bg-[var(--background)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                }`}
              >
                {sev}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleJumpToRootCause}
            className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 text-[11px] font-medium hover:border-[var(--accent)]"
          >
            <Crosshair className="h-3 w-3 text-[var(--accent)]" />
            Jump to Root Cause
          </button>
          <button
            type="button"
            onClick={() => setWrapLines((w) => !w)}
            className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] ${
              wrapLines ? "border-[var(--accent)] text-[var(--accent)]" : "border-[var(--border)] text-[var(--muted-foreground)]"
            } bg-[var(--background)]`}
          >
            <WrapText className="h-3 w-3" />
            Wrap
          </button>
          <button
            type="button"
            onClick={() => setShowTags((s) => !s)}
            className="rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 text-[11px] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
          >
            {showTags ? "Plain tokens" : "Highlight tags"}
          </button>
        </div>
      </div>

      <div className={cn("max-h-96 overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-200", className)}>
        {visibleLines.length === 0 ? (
          <div className="py-4 text-center text-zinc-400">No log lines match the selected filter.</div>
        ) : (
          visibleLines.map((line) => {
            const isTriggerLine = line.lineNumber === triggerLine;
            const isActiveMatch = activeMatchLine === line.lineNumber;
            return (
              <div
                key={line.lineNumber}
                ref={(el) => { lineRefs.current[line.lineNumber] = el; }}
                className={
                  isTriggerLine
                    ? `-mx-3 flex items-start border-l-2 border-red-500 bg-red-950/60 px-3 py-0.5 text-red-100 ${pulseTrigger ? "animate-pulse ring-1 ring-red-400" : ""}`
                    : isActiveMatch
                      ? "-mx-3 flex items-start bg-blue-950/50 px-3 py-0.5"
                      : "flex items-start py-0.5"
                }
              >
                <span className={`inline-block w-12 shrink-0 select-none pr-3 text-right ${isTriggerLine ? "text-red-300" : "text-zinc-500"}`}>
                  {line.lineNumber}
                </span>
                <span className={`min-w-0 flex-1 ${wrapLines ? "whitespace-pre-wrap break-words" : "whitespace-pre"}`}>
                  {renderLineTokens(line.text, showTags, selectedToken, (t) => setSelectedToken((p) => (p === t ? null : t)))}
                </span>
              </div>
            );
          })
        )}
      </div>

      {selectedToken && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--muted)] px-3 py-2 text-xs">
          <span>
            <code className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-zinc-100">{selectedToken}</code>{" "}
            masked in your browser (category:{" "}
            <strong>{selectedToken.replace(/^\[|_\d+\]$/g, "").replace(/_/g, " ").toLowerCase()}</strong>).
          </span>
          <button type="button" onClick={() => setSelectedToken(null)} className="text-[var(--muted-foreground)] hover:text-[var(--foreground)]">
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
