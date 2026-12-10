import {
  getKnownErrorById,
  type AnalysisResult,
  type Confidence,
  type Severity,
  type TriggerCandidate
} from "@crashcard/core";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Layers,
  RotateCw,
  Terminal,
  Wrench
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { TimelineChart } from "@/components/TimelineChart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export interface AnalysisViewData {
  scrubbedText: string;
  analysis: AnalysisResult;
  runCount: number;
  activeRunScope: "last" | "all";
  runStartLine: number;
  independentSecondaryTrigger: TriggerCandidate | null;
  elapsedMs: number;
}

export interface ResultsPageProps {
  analysisData: AnalysisViewData | null;
  isBusy: boolean;
  onChangeRunScope: (scope: "last" | "all") => void;
}

function confidenceBadgeClass(confidence: Confidence): string {
  if (confidence === "high") return "border-emerald-300 bg-emerald-100 text-emerald-900";
  if (confidence === "medium") return "border-amber-300 bg-amber-100 text-amber-900";
  return "border-rose-300 bg-rose-100 text-rose-900";
}

function severityBadgeClass(severity: Severity): string {
  if (severity === "FATAL") return "border-red-400 bg-red-100 text-red-900";
  if (severity === "ERROR") return "border-rose-300 bg-rose-50 text-rose-800";
  if (severity === "WARN") return "border-amber-300 bg-amber-50 text-amber-800";
  return "border-slate-200 bg-slate-100 text-slate-700";
}

function formatUtcTimestamp(ts: number | undefined): string | null {
  if (ts === undefined) return null;
  return new Date(ts).toISOString().replace("T", " ").replace(".000Z", " UTC");
}

function ContextLinesBlock({
  candidate
}: {
  candidate: TriggerCandidate;
}) {
  return (
    <div className="mt-3 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-200">
      {candidate.contextLines.map((line) => {
        const isTriggerLine = line.lineNumber === candidate.pattern.firstLine;
        return (
          <div
            key={line.lineNumber}
            className={
              isTriggerLine
                ? "-mx-3 border-l-2 border-red-500 bg-red-950/60 px-3 py-0.5 text-red-100"
                : "flex gap-3 py-0.5"
            }
          >
            <span className="inline-block w-12 shrink-0 select-none text-right text-slate-500">
              {line.lineNumber}
            </span>
            <span className="whitespace-pre-wrap break-words">{line.text}</span>
          </div>
        );
      })}
    </div>
  );
}

export function ResultsPage({
  analysisData,
  isBusy,
  onChangeRunScope
}: ResultsPageProps) {
  const [cascadeExpanded, setCascadeExpanded] = useState(false);
  const [runnerUpExpanded, setRunnerUpExpanded] = useState(false);

  if (!analysisData) {
    return (
      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <h1 className="text-lg font-semibold text-slate-900">No analysis run yet</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Paste a crash log, review the masked secrets, and click &ldquo;Looks good, analyze&rdquo;.
        </p>
        <div className="mt-4">
          <Link to="/">
            <Button type="button">
              <ArrowLeft className="h-4 w-4" />
              Go to Paste Screen
            </Button>
          </Link>
        </div>
      </section>
    );
  }

  const { analysis, runCount, activeRunScope, runStartLine, independentSecondaryTrigger, elapsedMs } =
    analysisData;
  const { trigger, runnerUp, cascadeGroups, cascadeTotalEvents, timeline, topPatterns } = analysis;
  const knownError = getKnownErrorById(trigger?.knownErrorId);
  const triggerTime = formatUtcTimestamp(trigger?.pattern.firstTimestamp);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/review">
            <Button type="button" variant="outline" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Review
            </Button>
          </Link>
          <Badge variant="outline">Domino Worker: {elapsedMs} ms</Badge>
          {analysis.toolHint && <Badge variant="secondary">{analysis.toolHint}</Badge>}
        </div>

        <span className="text-xs text-[var(--muted-foreground)]">
          Offline deterministic diagnosis (Phase 2 — zero AI/network calls)
        </span>
      </div>

      {/* Multi-run toggle */}
      {runCount > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-sm">
          <div className="flex items-center gap-2 text-slate-800">
            <RotateCw className="h-4 w-4 text-slate-600" />
            <span>
              Detected <strong>{runCount}</strong> runs/restarts in this log.{" "}
              {activeRunScope === "last"
                ? `Showing the latest run starting at line ${runStartLine}.`
                : "Showing all runs combined."}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={activeRunScope === "last" ? "default" : "outline"}
              disabled={isBusy}
              onClick={() => onChangeRunScope("last")}
            >
              Last Run Only
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeRunScope === "all" ? "default" : "outline"}
              disabled={isBusy}
              onClick={() => onChangeRunScope("all")}
            >
              All Runs ({runCount})
            </Button>
          </div>
        </div>
      )}

      {/* Edge-case notices */}
      {analysis.truncatedStartNotice && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>Log start looks cut off:</strong> This log starts mid-stack trace or was
            trimmed, so the true initial trigger may have happened before the visible lines.
          </div>
        </div>
      )}

      {analysis.usedLineOrderFallback && (
        <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-950">
          <Clock className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>Line-order fallback active:</strong> Reliable timestamps were not found on
            enough events, so trigger ordering and timeline buckets use <strong>line numbers</strong>.
          </div>
        </div>
      )}

      {/* Healthy log state */}
      {!analysis.hasFailure ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 shadow-sm">
          <div className="flex items-center gap-2 text-emerald-900">
            <CheckCircle2 className="h-5 w-5" />
            <h1 className="text-lg font-semibold">No failure found</h1>
          </div>
          <p className="mt-1.5 text-sm text-emerald-800">
            No fatal or error events were detected in this log.{" "}
            {topPatterns.length > 0
              ? `Found ${topPatterns.length} non-fatal warning pattern(s) below.`
              : "All events look healthy."}
          </p>
        </div>
      ) : (
        trigger && (
          <>
            {/* Primary Root-Cause Trigger Card */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className={severityBadgeClass(trigger.pattern.severity)}>
                      {trigger.pattern.severity}
                    </Badge>
                    <Badge className={confidenceBadgeClass(analysis.ruleConfidence)}>
                      Rule confidence: {analysis.ruleConfidence}
                    </Badge>
                    {trigger.pattern.classKey && (
                      <Badge variant="outline">{trigger.pattern.classKey}</Badge>
                    )}
                    <span className="text-xs text-[var(--muted-foreground)]">
                      Line {trigger.pattern.firstLine}
                      {triggerTime ? ` · ${triggerTime}` : ""} · Score {trigger.score}
                    </span>
                  </div>
                  <h1 className="pt-1 text-lg font-semibold text-slate-900">
                    {knownError ? knownError.title : "Primary Failure Trigger"}
                  </h1>
                </div>
              </div>

              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-900">
                {trigger.pattern.sample}
              </div>

              <ContextLinesBlock candidate={trigger} />

              {/* Offline KnownError Explanation */}
              {knownError ? (
                <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Wrench className="h-4 w-4 text-slate-700" />
                    Offline Rule Match ({knownError.classKey})
                  </div>
                  <p className="mt-1.5 text-sm text-slate-700">{knownError.summary}</p>
                  <p className="mt-1.5 text-xs text-slate-600">
                    <strong>Common cause:</strong> {knownError.whyItHappens}
                  </p>

                  <div className="mt-3 space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Offline Suggested Checks
                    </div>
                    <ul className="space-y-2 text-xs text-slate-800">
                      {knownError.suggestedFixes.map((fix, idx) => (
                        <li key={idx} className="rounded-md border border-slate-200 bg-white p-2.5">
                          <div>{fix.step}</div>
                          {fix.command && (
                            <div className="mt-1.5 flex items-center gap-1.5 rounded bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-slate-100">
                              <Terminal className="h-3 w-3 shrink-0 text-slate-400" />
                              <span>{fix.command}</span>
                            </div>
                          )}
                          {fix.caution && (
                            <div className="mt-1 text-[11px] text-amber-800">
                              Caution: {fix.caution}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
                  No exact match in the offline known-errors library. Plain-English AI diagnosis
                  for custom errors arrives in Phase 3.
                </div>
              )}
            </div>

            {/* Runner-up Candidate */}
            {runnerUp && (
              <div
                className={`rounded-xl border p-4 shadow-sm ${
                  analysis.ruleConfidence === "low"
                    ? "border-amber-300 bg-amber-50/50"
                    : "border-[var(--border)] bg-[var(--card)]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Runner-Up Candidate
                    </span>
                    <Badge className={severityBadgeClass(runnerUp.pattern.severity)}>
                      {runnerUp.pattern.severity}
                    </Badge>
                    <span className="text-xs text-slate-600">
                      Line {runnerUp.pattern.firstLine} · Score {runnerUp.score}
                    </span>
                    {analysis.ruleConfidence === "low" && (
                      <Badge variant="certain">Close tie — verify both</Badge>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setRunnerUpExpanded((prev) => !prev)}
                  >
                    {runnerUpExpanded ? "Hide Context" : "Inspect Context"}
                  </Button>
                </div>
                <div className="mt-2 font-mono text-xs text-slate-800">
                  {runnerUp.pattern.sample}
                </div>
                {runnerUpExpanded && <ContextLinesBlock candidate={runnerUp} />}
              </div>
            )}

            {/* Independent Secondary Trigger */}
            {independentSecondaryTrigger && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Second Independent Trigger
                  </span>
                  <Badge className={severityBadgeClass(independentSecondaryTrigger.pattern.severity)}>
                    {independentSecondaryTrigger.pattern.severity}
                  </Badge>
                  <span className="text-xs text-slate-600">
                    Line {independentSecondaryTrigger.pattern.firstLine} · Score{" "}
                    {independentSecondaryTrigger.score}
                  </span>
                </div>
                <div className="mt-2 font-mono text-xs text-slate-800">
                  {independentSecondaryTrigger.pattern.sample}
                </div>
              </div>
            )}
          </>
        )
      )}

      {/* Recharts Error-Spike Timeline */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Error-Spike Timeline</h2>
        <TimelineChart
          timeline={timeline}
          usedLineOrderFallback={analysis.usedLineOrderFallback}
        />
      </div>

      {/* Collapsed Cascade Symptoms */}
      {analysis.hasFailure && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
          <button
            type="button"
            onClick={() => setCascadeExpanded((prev) => !prev)}
            className="flex w-full items-center justify-between text-left"
          >
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-slate-600" />
              <span className="text-sm font-semibold text-slate-900">
                Cascading Symptoms ({cascadeTotalEvents} downstream event
                {cascadeTotalEvents === 1 ? "" : "s"} in {cascadeGroups.length} group
                {cascadeGroups.length === 1 ? "" : "s"})
              </span>
            </div>
            {cascadeGroups.length > 0 &&
              (cascadeExpanded ? (
                <ChevronDown className="h-4 w-4 text-slate-500" />
              ) : (
                <ChevronRight className="h-4 w-4 text-slate-500" />
              ))}
          </button>

          {cascadeGroups.length === 0 ? (
            <p className="mt-2 text-xs text-[var(--muted-foreground)]">
              No downstream cascading errors followed this trigger.
            </p>
          ) : (
            cascadeExpanded && (
              <div className="mt-3 space-y-2">
                {cascadeGroups.map((group) => (
                  <div
                    key={group.id}
                    className="rounded-lg border border-[var(--border)] bg-slate-50 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className={severityBadgeClass(group.severity)}>
                        {group.severity}
                      </Badge>
                      <Badge variant="outline">{group.count}x</Badge>
                      <span className="text-slate-600">
                        Lines {group.firstLine}–{group.lastLine}
                      </span>
                    </div>
                    <div className="mt-1.5 font-mono text-slate-800">{group.sample}</div>
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      )}

      {/* Top Clustered Patterns */}
      {topPatterns.length > 0 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">
            Clustered Error &amp; Warning Patterns ({topPatterns.length})
          </h2>
          <div className="space-y-2">
            {topPatterns.map((pat) => (
              <div
                key={pat.id}
                className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge className={severityBadgeClass(pat.severity)}>{pat.severity}</Badge>
                    {pat.classKey && <Badge variant="outline">{pat.classKey}</Badge>}
                    <span className="text-slate-500">
                      Lines {pat.firstLine}–{pat.lastLine}
                    </span>
                  </div>
                  <div className="mt-1 break-words font-mono text-slate-800">{pat.signature}</div>
                </div>
                <Badge variant="secondary">{pat.count}x</Badge>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
