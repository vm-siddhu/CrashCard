import { AlertTriangle, BookmarkCheck, Check, Copy, History, Share2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatRelativeAge } from "@/lib/deviceId";

export function ResultActionsCard({
  diagnosis,
  isAiSource,
  memoryMatch,
  feedbackState,
  onFeedback,
  copyStatus,
  onCopyMarkdown,
  onOpenShare,
  onOpenResolve,
  canResolve,
  resolvedSaved
}) {
  const [checkedSteps, setCheckedSteps] = useState({});

  function toggleStep(index) {
    setCheckedSteps((prev) => ({ ...prev, [index]: !prev[index] }));
  }

  return (
    <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
      {memoryMatch && memoryMatch.matchType !== "none" && memoryMatch.matches[0] && (
        <div className="rounded-lg border border-[var(--accent)]/40 bg-[var(--muted)] p-3.5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <History className="h-4 w-4 text-[var(--accent)]" />
              Seen {formatRelativeAge(memoryMatch.matches[0].createdAt)}
              {memoryMatch.matches[0].projectLabel ? ` in ${memoryMatch.matches[0].projectLabel}` : ""}
            </span>
            {feedbackState?.id === memoryMatch.matches[0].id && feedbackState.status === "saved" ? (
              <span className="text-xs text-[var(--accent)]">Feedback recorded</span>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onFeedback(memoryMatch.matches[0].id, true)}
                >
                  Worked again
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onFeedback(memoryMatch.matches[0].id, false)}
                >
                  Didn&apos;t work
                </Button>
              </div>
            )}
          </div>
          <p className="mt-1 text-xs text-[var(--muted-foreground)]">{memoryMatch.matches[0].note}</p>
          {feedbackState?.id === memoryMatch.matches[0].id && feedbackState.status === "error" && (
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              Could not save feedback right now. Try again when the API is reachable.
            </p>
          )}
        </div>
      )}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
            What to try
          </h2>
          <span className="text-xs text-[var(--muted-foreground)]">
            {isAiSource ? "AI-generated — double-check before running" : "Deterministic rule guidance"}
          </span>
        </div>

        <ul className="mt-3 space-y-2.5">
          {diagnosis.fixes.map((fix, idx) => (
            <li key={idx} className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3">
              <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(checkedSteps[idx])}
                  onChange={() => toggleStep(idx)}
                  className="mt-1 h-4 w-4 rounded accent-[var(--accent)]"
                />
                <span className={checkedSteps[idx] ? "line-through opacity-60" : ""}>{fix.step}</span>
              </label>
              {fix.command && (
                <pre className="mt-2 overflow-x-auto rounded bg-slate-950 px-2.5 py-1.5 font-sans text-xs text-slate-100">
                  {fix.command}
                </pre>
              )}
              {fix.caution && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>{fix.caution}</span>
                </p>
              )}
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-4">
        <Button type="button" variant="outline" size="sm" onClick={onCopyMarkdown}>
          {copyStatus === "copied" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copyStatus === "copied" ? "Copied!" : copyStatus === "failed" ? "Copy failed" : "Copy as Markdown"}
        </Button>

        <Button type="button" variant="outline" size="sm" onClick={onOpenShare}>
          <Share2 className="h-4 w-4" />
          Share Debug Card
        </Button>

        {canResolve && (
          <Button type="button" variant="outline" size="sm" onClick={onOpenResolve}>
            <BookmarkCheck className="h-4 w-4" />
            {resolvedSaved ? "Saved to Fix Memory" : "Mark Resolved"}
          </Button>
        )}
      </div>
    </div>
  );
}
