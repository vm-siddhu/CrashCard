import { BookmarkCheck, Check, Copy, Loader2, RotateCcw, Share2 } from "lucide-react";
import { severityBadgeClass } from "@/components/DiagnosisCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { sanitizeUserFacingCopy } from "@/lib/resultHelpers";

export function TriageVerdictCard({
  trigger,
  diagnosis,
  ruleConfidence,
  toolHint,
  aiStatus,
  copyStatus,
  canResolve,
  resolvedSaved,
  onRetryAi,
  onCopyMarkdown,
  onOpenShare,
  onOpenResolve,
  onReset
}) {
  if (!trigger || !diagnosis) {
    return (
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              What broke
            </h2>
            <h1 className="mt-1 text-xl font-semibold">No failure found</h1>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">
              All scanned log lines look healthy or informational.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onReset}>
            <RotateCcw className="h-3.5 w-3.5" />
            New Analysis
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={severityBadgeClass(trigger.pattern.severity)}>
            {trigger.pattern.severity}
          </Badge>
          <Badge variant="outline" className="font-mono">
            Line {trigger.pattern.firstLine}
          </Badge>
          <Badge variant="outline">
            {diagnosis.confidence ?? ruleConfidence} confidence
          </Badge>
          {toolHint && <Badge variant="outline">{toolHint}</Badge>}
        </div>

        <div className="flex items-center gap-2">
          {aiStatus === "loading" && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
              Refining summary...
            </span>
          )}
          {aiStatus === "error" && (
            <button
              type="button"
              onClick={onRetryAi}
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Offline rule used — Retry
            </button>
          )}
        </div>
      </div>

      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
          What broke
        </h2>
        <h1 className="mt-1 text-xl font-semibold tracking-tight">
          {sanitizeUserFacingCopy(diagnosis.headline)}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--muted-foreground)]">
          {sanitizeUserFacingCopy(diagnosis.explanation)}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
        <div className="flex flex-wrap items-center gap-2">
          {canResolve ? (
            <Button
              type="button"
              size="sm"
              onClick={onOpenResolve}
              className="bg-[var(--accent)] text-[var(--accent-foreground)] hover:opacity-90"
            >
              <BookmarkCheck className="h-4 w-4" />
              {resolvedSaved ? "Saved to Fix Memory" : "Mark Resolved"}
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={onOpenShare}
              className="bg-[var(--accent)] text-[var(--accent-foreground)] hover:opacity-90"
            >
              <Share2 className="h-4 w-4" />
              Share Debug Card
            </Button>
          )}

          {canResolve && (
            <Button type="button" variant="outline" size="sm" onClick={onOpenShare}>
              <Share2 className="h-4 w-4" />
              Share Debug Card
            </Button>
          )}

          <Button type="button" variant="outline" size="sm" onClick={onCopyMarkdown}>
            {copyStatus === "copied" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copyStatus === "copied" ? "Copied Markdown" : "Copy Markdown"}
          </Button>
        </div>

        <Button type="button" variant="ghost" size="sm" onClick={onReset}>
          <RotateCcw className="h-3.5 w-3.5" />
          New Analysis
        </Button>
      </div>
    </div>
  );
}
