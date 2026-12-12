import { EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

function formatSummary(counts, total) {
  if (total === 0) return "0 secrets found automatically — highlight text below to mask manually.";
  const parts = Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([key, count]) => `${count} ${key.toLowerCase().replace(/_/g, " ")}`);
  return `${total} item${total === 1 ? "" : "s"} hidden locally (${parts.join(", ")})`;
}

function renderBefore(text, matches) {
  const nodes = [];
  let cursor = 0;
  matches.forEach((match, idx) => {
    if (match.originalStart > cursor) nodes.push(text.slice(cursor, match.originalStart));
    nodes.push(
      <mark key={`b-${idx}-${match.originalStart}`} className="rounded bg-[var(--accent)]/15 px-0.5 text-[var(--foreground)] underline decoration-[var(--accent)]">
        {text.slice(match.originalStart, match.originalEnd)}
      </mark>
    );
    cursor = match.originalEnd;
  });
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

function renderAfter(scrubbedText, rawText, matches, onUnmask) {
  const nodes = [];
  let cursor = 0;
  matches.forEach((match, idx) => {
    if (match.scrubbedStart > cursor) nodes.push(scrubbedText.slice(cursor, match.scrubbedStart));
    const token = scrubbedText.slice(match.scrubbedStart, match.scrubbedEnd);
    const rawValue = rawText.slice(match.originalStart, match.originalEnd);
    nodes.push(
      <button
        key={`a-${idx}-${match.scrubbedStart}`}
        type="button"
        title="Click to unmask false positive"
        onClick={() => onUnmask(rawValue)}
        className="mx-0.5 inline cursor-pointer rounded border border-[var(--border)] bg-slate-800 px-1 font-sans text-xs text-slate-100 hover:border-[var(--accent)]"
      >
        {token}
      </button>
    );
    cursor = match.scrubbedEnd;
  });
  if (cursor < scrubbedText.length) nodes.push(scrubbedText.slice(cursor));
  return nodes;
}

export function SecretScrubPreview({
  rawText, reviewData, isBusy, allowUnmasked, manualMasks,
  onToggleUnmaskValue, onAddManualMask, onRemoveManualMask
}) {
  const [selection, setSelection] = useState("");
  useEffect(() => { setSelection(""); }, [rawText]);

  function captureSelection() {
    setSelection((window.getSelection()?.toString() || "").trim().slice(0, 120));
  }

  if (!reviewData && isBusy) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--muted)] p-4 text-sm text-[var(--muted-foreground)]">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
        Scanning log for secrets inside your browser...
      </div>
    );
  }
  if (!reviewData) {
    return (
      <div className="rounded-lg border border-dashed border-[var(--border)] p-4 text-sm text-[var(--muted-foreground)]">
        Paste a crash log above or pick a sample to preview hidden secrets on this screen.
      </div>
    );
  }

  const total = Object.values(reviewData.result.counts).reduce((sum, n) => sum + n, 0);
  return (
    <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
          <span>{formatSummary(reviewData.result.counts, total)}</span>
        </div>
        {selection && (
          <Button type="button" size="sm" variant="outline" onClick={() => { onAddManualMask(selection); setSelection(""); }}>
            <EyeOff className="h-3.5 w-3.5" /> Mask &ldquo;{selection.slice(0, 24)}&rdquo;
          </Button>
        )}
      </div>

      {(allowUnmasked.length > 0 || manualMasks.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {allowUnmasked.length > 0 && <span className="text-[var(--muted-foreground)]">Unmasked (click to re-mask):</span>}
          {allowUnmasked.map((item) => (
            <button key={`u-${item}`} type="button" onClick={() => onToggleUnmaskValue(item)} className="rounded border border-[var(--accent)]/50 bg-[var(--muted)] px-2 py-0.5 hover:border-[var(--accent)]">
              {item.slice(0, 24)} ×
            </button>
          ))}
          {manualMasks.length > 0 && <span className="text-[var(--muted-foreground)]">Manual masks:</span>}
          {manualMasks.map((needle) => (
            <button key={`m-${needle}`} type="button" onClick={() => onRemoveManualMask(needle)} className="rounded border border-[var(--border)] bg-[var(--muted)] px-2 py-0.5 hover:border-[var(--accent)]">
              {needle.slice(0, 24)} ×
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div>
          <div className="mb-1 text-xs font-medium text-[var(--muted-foreground)]">Original (stays in browser — select text to mask)</div>
          <pre
            tabIndex={0}
            onMouseUp={captureSelection}
            onTouchEnd={captureSelection}
            onKeyUp={captureSelection}
            className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3 font-mono text-xs leading-relaxed"
          >
            {renderBefore(reviewData.preprocessedText, reviewData.matches)}
          </pre>
        </div>
        <div>
          <div className="mb-1 text-xs font-medium text-[var(--muted-foreground)]">Masked preview (click a badge to unmask)</div>
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-200">
            {renderAfter(reviewData.result.text, reviewData.preprocessedText, reviewData.matches, onToggleUnmaskValue)}
          </pre>
        </div>
      </div>
    </div>
  );
}
