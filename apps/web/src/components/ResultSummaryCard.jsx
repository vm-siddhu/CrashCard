import { ArrowLeft, ChevronDown, ChevronRight, Loader2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { severityBadgeClass } from "@/components/DiagnosisCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function EmptyResultCard({ isBusy }) {
  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
      <h1 className="text-lg font-semibold">
        {isBusy ? "Analyzing scrubbed log..." : "No incident analyzed yet"}
      </h1>
      <p className="mt-1 text-sm text-[var(--muted-foreground)]">
        {isBusy
          ? "Please wait while the browser worker groups stack frames."
          : "Paste a crash log or open the sample incident to inspect results."}
      </p>
      {!isBusy && (
        <Link to="/try" className="mt-4 inline-block">
          <Button type="button" variant="outline">
            <ArrowLeft className="h-4 w-4" />
            Go to /try
          </Button>
        </Link>
      )}
    </section>
  );
}

export function ResultSummaryCard({
  trigger,
  runnerUp,
  knownError,
  diagnosis,
  ruleConfidence,
  toolHint,
  aiStatus,
  independentSecondary,
  onRetryAi
}) {
  const [showRunnerUp, setShowRunnerUp] = useState(false);

  if (!trigger || !diagnosis) {
    return (
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
        <h1 className="text-lg font-semibold">What broke</h1>
        <p className="mt-2 text-sm text-[var(--muted-foreground)]">
          No failure signature was detected in this log. All lines look healthy or informational.
        </p>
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
          <Badge variant="outline">Line {trigger.pattern.firstLine}</Badge>
          <Badge variant="outline">{diagnosis.confidence ?? ruleConfidence} confidence</Badge>
          {toolHint && <Badge variant="outline">{toolHint}</Badge>}
        </div>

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

      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
          What broke
        </h2>
        <h1 className="mt-1 text-xl font-semibold tracking-tight">{diagnosis.headline}</h1>
        <p className="mt-2 text-sm text-[var(--muted-foreground)]">{diagnosis.explanation}</p>
      </div>

      <div className="border-t border-[var(--border)] pt-4">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
          Why we think so
        </h2>
        <p className="mt-1 text-sm">{diagnosis.whyThisIsTheTrigger}</p>
        {knownError && (
          <p className="mt-1 text-xs text-[var(--muted-foreground)]">
            Matched known pattern: {knownError.classKey}
          </p>
        )}
        {independentSecondary && (
          <p className="mt-2 text-xs text-[var(--muted-foreground)]">
            Another unrelated error also appeared later at line{" "}
            {independentSecondary.pattern.firstLine}: {independentSecondary.pattern.sample}
          </p>
        )}
      </div>

      {runnerUp && (
        <div className="border-t border-[var(--border)] pt-3">
          <button
            type="button"
            onClick={() => setShowRunnerUp((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:underline"
          >
            {showRunnerUp ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            Runner-up candidate (Line {runnerUp.pattern.firstLine}, score {runnerUp.score})
          </button>
          {showRunnerUp && (
            <div className="mt-2 rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3 font-mono text-xs">
              {runnerUp.pattern.sample}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
