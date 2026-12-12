import { ChevronDown, ChevronUp, EyeOff, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const CATEGORY_LABELS = {
  DB_URL: ["DB URL", "DB URLs"],
  API_KEY: ["API Key", "API Keys"],
  EMAIL: ["Email", "Emails"],
  IP: ["IP", "IPs"],
  USER_PATH: ["User", "Users"],
  AUTH_TOKEN: ["Auth Token", "Auth Tokens"],
  JWT: ["JWT", "JWTs"],
  PRIVATE_KEY: ["Private Key", "Private Keys"],
  KV_SECRET: ["Secret Value", "Secret Values"],
  HIGH_ENTROPY: ["High-Entropy Token", "High-Entropy Tokens"]
};

function formatShieldSummary(counts, total) {
  if (total === 0) return "Privacy Shield active — 0 secrets detected (select text to mask manually)";
  const parts = Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([key, count]) => {
      const label = CATEGORY_LABELS[key];
      const text = label ? (count === 1 ? label[0] : label[1]) : key.toLowerCase().replace(/_/g, " ");
      return `${count} ${text}`;
    });
  return `${total} secret${total === 1 ? "" : "s"} masked locally: ${parts.join(", ")}`;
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
        className="mx-0.5 inline cursor-pointer rounded border border-zinc-700 bg-zinc-800 px-1 font-mono text-[11px] text-zinc-100 hover:border-[var(--accent)]"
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
  const [expanded, setExpanded] = useState(false);
  const [selection, setSelection] = useState("");
  useEffect(() => { setSelection(""); }, [rawText]);

  function captureSelection() {
    setSelection((window.getSelection()?.toString() || "").trim().slice(0, 120));
  }

  if (!reviewData && isBusy) {
    return (
      <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
        <div className="h-4 w-64 animate-pulse rounded bg-[var(--muted)]" />
        <div className="h-3 w-40 animate-pulse rounded bg-[var(--muted)]" />
      </div>
    );
  }
  if (!reviewData) return null;

  const total = Object.values(reviewData.result.counts).reduce((sum, n) => sum + n, 0);

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-medium sm:text-sm">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent)]" />
          <span>{formatShieldSummary(reviewData.result.counts, total)}</span>
        </div>
        <div className="flex items-center gap-2">
          {selection && (
            <Button type="button" size="sm" variant="outline" onClick={() => { onAddManualMask(selection); setSelection(""); }}>
              <EyeOff className="h-3.5 w-3.5" /> Mask &ldquo;{selection.slice(0, 20)}&rdquo;
            </Button>
          )}
          <Button type="button" size="sm" variant="outline" onClick={() => setExpanded((e) => !e)}>
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            Review Redactions
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="space-y-3 border-t border-[var(--border)] p-4">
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
              <div className="mb-1 text-xs font-medium text-[var(--muted-foreground)]">Masked (click a tag to unmask)</div>
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-200">
                {renderAfter(reviewData.result.text, reviewData.preprocessedText, reviewData.matches, onToggleUnmaskValue)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
