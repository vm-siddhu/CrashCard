import { BookmarkCheck, Bot, ChevronDown, Download, Loader2, RotateCcw, Share2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
  canResolve,
  resolvedSaved,
  onRetryAi,
  onCopyForAiAgent,
  onExportFormat,
  onOpenShare,
  onOpenResolve,
  onReset
}) {
  const [exportOpen, setExportOpen] = useState(false);
  const exportRef = useRef(null);

  useEffect(() => {
    if (!exportOpen) return;
    function onOutside(e) {
      if (exportRef.current && !exportRef.current.contains(e.target)) setExportOpen(false);
    }
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [exportOpen]);

  if (!trigger || !diagnosis) {
    return (
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              Root Cause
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
          <Badge variant="outline" className="font-mono">Line {trigger.pattern.firstLine}</Badge>
          <Badge variant="outline">{diagnosis.confidence ?? ruleConfidence} confidence</Badge>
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
            <button type="button" onClick={onRetryAi} className="text-xs font-medium text-[var(--accent)] hover:underline">
              Offline rule used — Retry
            </button>
          )}
        </div>
      </div>

      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
          Root Cause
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
            <Button type="button" size="sm" onClick={onOpenResolve} className="bg-[var(--accent)] text-[var(--accent-foreground)] hover:opacity-90">
              <BookmarkCheck className="h-4 w-4" />
              {resolvedSaved ? "Saved to Playbook" : "Mark Resolved"}
            </Button>
          ) : (
            <Button type="button" size="sm" onClick={onOpenShare} className="bg-[var(--accent)] text-[var(--accent-foreground)] hover:opacity-90">
              <Share2 className="h-4 w-4" />
              Share Report
            </Button>
          )}

          <Button type="button" variant="outline" size="sm" onClick={onCopyForAiAgent}>
            <Bot className="h-4 w-4" />
            Copy for AI Agent
          </Button>

          <div ref={exportRef} className="relative">
            <Button type="button" variant="outline" size="sm" onClick={() => setExportOpen((o) => !o)}>
              <Download className="h-4 w-4" />
              Export
              <ChevronDown className="h-3.5 w-3.5" />
            </Button>
            {exportOpen && (
              <div className="absolute left-0 top-9 z-40 w-52 rounded-lg border border-[var(--border)] bg-[var(--card)] p-1.5 text-xs shadow-xl">
                <button type="button" onClick={() => { setExportOpen(false); onExportFormat("github"); }} className="block w-full rounded px-2.5 py-1.5 text-left hover:bg-[var(--muted)]">
                  Copy as GitHub Issue
                </button>
                <button type="button" onClick={() => { setExportOpen(false); onExportFormat("slack"); }} className="block w-full rounded px-2.5 py-1.5 text-left hover:bg-[var(--muted)]">
                  Copy for Slack / Discord
                </button>
                <button type="button" onClick={() => { setExportOpen(false); onExportFormat("postmortem"); }} className="block w-full rounded px-2.5 py-1.5 text-left hover:bg-[var(--muted)]">
                  Download Postmortem (.md)
                </button>
              </div>
            )}
          </div>

          {canResolve && (
            <Button type="button" variant="outline" size="sm" onClick={onOpenShare}>
              <Share2 className="h-4 w-4" />
              Share Report
            </Button>
          )}
        </div>

        <Button type="button" variant="ghost" size="sm" onClick={onReset}>
          <RotateCcw className="h-3.5 w-3.5" />
          New Analysis
        </Button>
      </div>
    </div>
  );
}
