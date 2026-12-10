import type { DetailedRedactionMatch, ScrubResult } from "@crashcard/core";
import { ArrowLeft, Eye, EyeOff, Plus, ShieldAlert, ShieldCheck } from "lucide-react";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export interface ReviewData {
  preprocessedText: string;
  truncatedLinesCount: number;
  result: ScrubResult;
  matches: DetailedRedactionMatch[];
  elapsedMs: number;
}

export interface ReviewPageProps {
  reviewData: ReviewData | null;
  allowUnmasked: string[];
  manualMasks: string[];
  isScrubbing: boolean;
  onToggleUnmaskValue: (rawValue: string) => void;
  onAddManualMask: (needle: string) => void;
  onRemoveManualMask: (needle: string) => void;
}

const CATEGORY_DISPLAY: Record<string, string> = {
  API_KEY: "API key",
  DB_URL: "database URL",
  AUTH_URL: "credential URL",
  AUTH_TOKEN: "auth header",
  TOKEN: "JWT / token",
  PRIVATE_KEY: "private key",
  SECRET: "key-value secret",
  POSSIBLE_SECRET: "possible secret",
  EMAIL: "email",
  IP: "IP address",
  USER: "local user path",
  MANUAL: "manual mask"
};

function formatCategoryCount(category: string, count: number): string {
  const base = CATEGORY_DISPLAY[category] ?? category.toLowerCase();
  if (count === 1) return `1 ${base}`;
  if (base.endsWith("s")) return `${count} ${base}es`;
  return `${count} ${base}s`;
}

function buildSummaryText(counts: Record<string, number>, total: number): string {
  if (total === 0) {
    return "0 items masked automatically. Review the log below and select any sensitive string to mask it manually.";
  }
  const parts = Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([category, count]) => formatCategoryCount(category, count));

  return `${total} ${total === 1 ? "item" : "items"} masked: ${parts.join(", ")}`;
}

function renderBeforeSegments(
  preprocessedText: string,
  matches: DetailedRedactionMatch[]
): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;

  matches.forEach((match, idx) => {
    if (match.originalStart > cursor) {
      nodes.push(preprocessedText.slice(cursor, match.originalStart));
    }
    const rawSlice = preprocessedText.slice(match.originalStart, match.originalEnd);
    const isPossible = match.confidence === "possible";
    nodes.push(
      <mark
        key={`before-${idx}-${match.originalStart}`}
        title={`${match.label} (${match.confidence})`}
        className={
          isPossible
            ? "rounded border border-dashed border-violet-500 bg-violet-100 px-0.5 text-violet-950"
            : "rounded bg-amber-200/80 px-0.5 text-amber-950"
        }
      >
        {rawSlice}
      </mark>
    );
    cursor = match.originalEnd;
  });

  if (cursor < preprocessedText.length) {
    nodes.push(preprocessedText.slice(cursor));
  }
  return nodes;
}

function renderAfterSegments(
  scrubbedText: string,
  preprocessedText: string,
  matches: DetailedRedactionMatch[],
  onUnmask: (rawValue: string) => void
): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;

  matches.forEach((match, idx) => {
    if (match.scrubbedStart > cursor) {
      nodes.push(scrubbedText.slice(cursor, match.scrubbedStart));
    }
    const rawValue = preprocessedText.slice(match.originalStart, match.originalEnd);
    const isPossible = match.confidence === "possible";

    nodes.push(
      <button
        key={`after-${idx}-${match.scrubbedStart}`}
        type="button"
        onClick={() => onUnmask(rawValue)}
        title={`Click to unmask "${match.label}" if this is a false positive`}
        className={`mx-0.5 inline-flex cursor-pointer items-center rounded px-1 py-0 font-mono text-xs font-semibold transition-opacity hover:opacity-80 ${
          isPossible
            ? "border border-dashed border-violet-500 bg-violet-100 text-violet-900"
            : "border border-emerald-400 bg-emerald-100 text-emerald-950"
        }`}
      >
        {match.label}
      </button>
    );

    cursor = match.scrubbedEnd;
  });

  if (cursor < scrubbedText.length) {
    nodes.push(scrubbedText.slice(cursor));
  }
  return nodes;
}

export function ReviewPage({
  reviewData,
  allowUnmasked,
  manualMasks,
  isScrubbing,
  onToggleUnmaskValue,
  onAddManualMask,
  onRemoveManualMask
}: ReviewPageProps) {
  const [selectedText, setSelectedText] = useState("");
  const [customInput, setCustomInput] = useState("");
  const [showPhase2Notice, setShowPhase2Notice] = useState(false);

  const possibleCount = useMemo(
    () =>
      reviewData?.result.redactions.filter((r) => r.confidence === "possible").length ?? 0,
    [reviewData]
  );

  if (!reviewData) {
    return (
      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <h1 className="text-lg font-semibold text-slate-900">Nothing to review yet</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Paste or choose a crash log on the Analyze screen first to run the local secret scrubber.
        </p>
        <div className="mt-4">
          <Link to="/">
            <Button type="button" variant="default">
              <ArrowLeft className="h-4 w-4" />
              Go to Paste Screen
            </Button>
          </Link>
        </div>
      </section>
    );
  }

  const { preprocessedText, truncatedLinesCount, result, matches, elapsedMs } = reviewData;
  const totalMasked = result.redactions.length;
  const summaryText = buildSummaryText(result.counts, totalMasked);

  function handleSelectionCapture(): void {
    const selection = window.getSelection()?.toString() ?? "";
    const trimmed = selection.replace(/^\n+|\n+$/g, "");
    if (trimmed.length >= 2 && trimmed.length <= 500 && !trimmed.includes("\n")) {
      setSelectedText(trimmed);
    }
  }

  function handleCustomSubmit(event: FormEvent): void {
    event.preventDefault();
    const trimmed = customInput.trim();
    if (!trimmed) return;
    onAddManualMask(trimmed);
    setCustomInput("");
  }

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-700" />
              <h1 className="text-xl font-semibold text-slate-900">Review Masked Secrets</h1>
            </div>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">
              Automated masking reduces leaks, though no pattern detector catches everything. Please
              double-check highlighted lines before continuing.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline">Worker: {elapsedMs} ms</Badge>
            {truncatedLinesCount > 0 && (
              <Badge variant="certain">{truncatedLinesCount} long line(s) capped at 5,000 chars</Badge>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900">
          <span>{summaryText}</span>
          {possibleCount > 0 && (
            <Badge variant="possible">
              <ShieldAlert className="mr-1 h-3 w-3" />
              {possibleCount} high-entropy match{possibleCount === 1 ? "" : "es"} (verify)
            </Badge>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <form onSubmit={handleCustomSubmit} className="flex flex-1 flex-wrap items-center gap-2">
            <input
              type="text"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="Missed something? Type or paste any text to mask everywhere..."
              className="h-9 min-w-[240px] flex-1 rounded-md border border-[var(--border)] px-3 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
            <Button type="submit" size="sm" variant="secondary" disabled={!customInput.trim()}>
              <Plus className="h-3.5 w-3.5" />
              Mask Everywhere
            </Button>
          </form>

          {selectedText && (
            <Button
              type="button"
              size="sm"
              variant="default"
              onClick={() => {
                onAddManualMask(selectedText);
                setSelectedText("");
                window.getSelection()?.removeAllRanges();
              }}
            >
              Mask &ldquo;{selectedText.slice(0, 24)}
              {selectedText.length > 24 ? "…" : ""}&rdquo; Everywhere
            </Button>
          )}
        </div>

        {(allowUnmasked.length > 0 || manualMasks.length > 0) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3 text-xs">
            {allowUnmasked.map((val) => (
              <button
                key={`unmasked-${val}`}
                type="button"
                onClick={() => onToggleUnmaskValue(val)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-slate-700 hover:bg-slate-100"
                title="Click to re-mask this value"
              >
                <Eye className="h-3 w-3 text-slate-500" />
                Unmasked: <code>{val.slice(0, 24)}{val.length > 24 ? "…" : ""}</code> (re-mask)
              </button>
            ))}
            {manualMasks.map((val) => (
              <button
                key={`manual-${val}`}
                type="button"
                onClick={() => onRemoveManualMask(val)}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-emerald-900 hover:bg-emerald-100"
                title="Click to remove this manual mask"
              >
                <EyeOff className="h-3 w-3" />
                Manual mask: <code>{val.slice(0, 24)}{val.length > 24 ? "…" : ""}</code> (remove)
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Before (Browser Memory Only)</h2>
            <span className="text-xs text-[var(--muted-foreground)]">
              Select any text to mask it everywhere
            </span>
          </div>
          <pre
            onMouseUp={handleSelectionCapture}
            className="max-h-[460px] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[var(--border)] bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-800"
          >
            {renderBeforeSegments(preprocessedText, matches)}
          </pre>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">After (Scrubbed Output)</h2>
            <span className="text-xs text-[var(--muted-foreground)]">
              Click any <code>[LABEL]</code> pill to unmask a false positive
            </span>
          </div>
          <pre
            onMouseUp={handleSelectionCapture}
            className="max-h-[460px] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[var(--border)] bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100"
          >
            {renderAfterSegments(result.text, preprocessedText, matches, onToggleUnmaskValue)}
          </pre>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
        <Link to="/">
          <Button type="button" variant="outline">
            <ArrowLeft className="h-4 w-4" />
            Back to Paste Screen
          </Button>
        </Link>

        <Button
          type="button"
          disabled={isScrubbing}
          onClick={() => setShowPhase2Notice(true)}
        >
          Continue to Root-Cause Analysis
        </Button>
      </div>

      {showPhase2Notice && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
          Phase 1 checkpoint complete: the scrubbed log ({result.text.length.toLocaleString()}{" "}
          chars, {totalMasked} redaction{totalMasked === 1 ? "" : "s"}) is ready in browser memory.
          Domino Effect detection and the error-spike timeline are implemented in Phase 2.
        </div>
      )}
    </section>
  );
}
