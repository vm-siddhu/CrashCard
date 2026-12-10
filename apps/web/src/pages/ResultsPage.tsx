import {
  computeTriggerFingerprint,
  getKnownErrorById,
  type AnalysisResult,
  type CardPayload,
  type Confidence,
  type Diagnosis,
  type FixMemory,
  type Severity,
  type TriggerCandidate,
  type TriggerFingerprint
} from "@crashcard/core";
import {
  AlertTriangle,
  ArrowLeft,
  BookmarkCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  History,
  Layers,
  Loader2,
  RefreshCw,
  RotateCw,
  Share2,
  Sparkles,
  Terminal,
  ThumbsDown,
  ThumbsUp,
  Wrench
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ResolveModal } from "@/components/ResolveModal";
import { ShareCardModal } from "@/components/ShareCardModal";
import { TimelineChart } from "@/components/TimelineChart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  matchFixMemories,
  requestAiDiagnosis,
  sendFixMemoryFeedback,
  type AnalyzeApiResponse,
  type MemoryMatchApiResponse
} from "@/lib/api";
import { formatRelativeAge } from "@/lib/deviceId";
import { copyTextToClipboard, formatCardAsMarkdown } from "@/lib/markdown";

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
  redactionCounts: Record<string, number>;
  isBusy: boolean;
  onChangeRunScope: (scope: "last" | "all") => void;
}

type AiFetchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: AnalyzeApiResponse }
  | { status: "error"; message: string };

function confidenceBadgeClass(confidence: Confidence): string {
  if (confidence === "high") {
    return "border-emerald-300 bg-emerald-100 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-200";
  }
  if (confidence === "medium") {
    return "border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-200";
  }
  return "border-rose-300 bg-rose-100 text-rose-900 dark:border-rose-700 dark:bg-rose-950/70 dark:text-rose-200";
}

function severityBadgeClass(severity: Severity): string {
  if (severity === "FATAL") {
    return "border-red-400 bg-red-100 text-red-900 dark:border-red-700 dark:bg-red-950/70 dark:text-red-200";
  }
  if (severity === "ERROR") {
    return "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-200";
  }
  if (severity === "WARN") {
    return "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200";
  }
  return "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300";
}

function formatUtcTimestamp(ts: number | undefined): string | null {
  if (ts === undefined) return null;
  return new Date(ts).toISOString().replace("T", " ").replace(".000Z", " UTC");
}

function ContextLinesBlock({ candidate }: { candidate: TriggerCandidate }) {
  return (
    <div className="mt-3 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-200">
      {candidate.contextLines.map((line) => {
        const isTriggerLine = line.lineNumber === candidate.pattern.firstLine;
        return (
          <div
            key={line.lineNumber}
            className={
              isTriggerLine
                ? "-mx-3 flex items-start border-l-2 border-red-500 bg-red-950/60 px-3 py-0.5 text-red-100"
                : "flex items-start py-0.5"
            }
          >
            <span
              className={`inline-block w-12 shrink-0 select-none pr-3 text-right ${
                isTriggerLine ? "text-red-300" : "text-slate-500"
              }`}
            >
              {line.lineNumber}
            </span>
            <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">{line.text}</span>
          </div>
        );
      })}
    </div>
  );
}

export function ResultsPage({
  analysisData,
  redactionCounts,
  isBusy,
  onChangeRunScope
}: ResultsPageProps) {
  const [cascadeExpanded, setCascadeExpanded] = useState(false);
  const [runnerUpExpanded, setRunnerUpExpanded] = useState(false);
  const [aiState, setAiState] = useState<AiFetchState>({ status: "idle" });
  const [aiSlowWake, setAiSlowWake] = useState(false);
  const [aiRetryNonce, setAiRetryNonce] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);
  const [resolveOpen, setResolveOpen] = useState(false);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [fingerprint, setFingerprint] = useState<TriggerFingerprint | null>(null);
  const [memoryMatch, setMemoryMatch] = useState<MemoryMatchApiResponse | null>(null);
  const [feedbackGivenId, setFeedbackGivenId] = useState<string | null>(null);
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [resolvedSavedBanner, setResolvedSavedBanner] = useState(false);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const runAiLookup = useCallback((analysis: AnalysisResult, signal?: AbortSignal) => {
    setAiState({ status: "loading" });
    setAiSlowWake(false);
    const wakeTimer = setTimeout(() => {
      if (!signal?.aborted) setAiSlowWake(true);
    }, 3000);

    requestAiDiagnosis(analysis, signal)
      .then((data) => {
        if (signal?.aborted) return;
        setAiState({ status: "ready", data });
      })
      .catch((err: unknown) => {
        if (signal?.aborted) return;
        setAiState({
          status: "error",
          message: err instanceof Error ? err.message : "Could not reach AI diagnosis endpoint."
        });
      })
      .finally(() => {
        clearTimeout(wakeTimer);
        if (!signal?.aborted) setAiSlowWake(false);
      });
  }, []);

  useEffect(() => {
    if (!analysisData || !analysisData.analysis.hasFailure || analysisData.analysis.candidates.length === 0) {
      setAiState({ status: "idle" });
      return;
    }

    const controller = new AbortController();
    runAiLookup(analysisData.analysis, controller.signal);
    return () => controller.abort();
  }, [analysisData, aiRetryNonce, runAiLookup]);

  useEffect(() => {
    const trig = analysisData?.analysis.trigger;
    setMemoryMatch(null);
    setFeedbackGivenId(null);
    setResolvedSavedBanner(false);

    if (!analysisData?.analysis.hasFailure || !trig) {
      setFingerprint(null);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    computeTriggerFingerprint(trig.pattern)
      .then((fp) => {
        if (cancelled) return;
        setFingerprint(fp);
        if (fp.isLowSpecificity) return;

        return matchFixMemories(fp.exactKey, fp.classKey, controller.signal).then((matched) => {
          if (!cancelled && !controller.signal.aborted) {
            setMemoryMatch(matched);
          }
        });
      })
      .catch(() => {
        // Fix Memory lookup is non-blocking; ignore offline/unconfigured API errors here.
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [analysisData]);

  if (!analysisData) {
    return (
      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <h1 className="text-lg font-semibold">No analysis run yet</h1>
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

  const {
    analysis,
    runCount,
    activeRunScope,
    runStartLine,
    independentSecondaryTrigger,
    elapsedMs
  } = analysisData;
  const { trigger, runnerUp, cascadeGroups, cascadeTotalEvents, timeline, topPatterns } = analysis;
  const knownError = getKnownErrorById(trigger?.knownErrorId);
  const triggerTime = formatUtcTimestamp(trigger?.pattern.firstTimestamp);

  const shareDiagnosis: Diagnosis | null =
    aiState.status === "ready"
      ? aiState.data.diagnosis
      : trigger
        ? {
            triggerId: trigger.id,
            headline: knownError ? knownError.title : "Primary Failure Trigger",
            explanation: knownError
              ? knownError.summary
              : `Earliest ${trigger.pattern.severity} event at line ${trigger.pattern.firstLine}: ${trigger.pattern.sample}`,
            whyThisIsTheTrigger: knownError
              ? `Matched offline rule ${knownError.classKey} at line ${trigger.pattern.firstLine}.`
              : `Selected by CrashCard domino scoring (score ${trigger.score}).`,
            confidence: analysis.ruleConfidence,
            fixes: knownError
              ? knownError.suggestedFixes.map((fix) => ({ ...fix }))
              : [{ step: `Inspect lines around line ${trigger.pattern.firstLine}.` }],
            evidenceLines: [trigger.pattern.firstLine]
          }
        : null;

  const shareCardPayload: CardPayload | null = trigger
    ? {
        toolHint: analysis.toolHint,
        ruleConfidence: analysis.ruleConfidence,
        usedLineOrderFallback: analysis.usedLineOrderFallback,
        truncatedStartNotice: analysis.truncatedStartNotice,
        trigger: {
          ...trigger,
          contextLines: trigger.contextLines.slice(0, 25).map((line) => ({
            lineNumber: line.lineNumber,
            text: line.text.slice(0, 800)
          }))
        },
        runnerUp: runnerUp
          ? {
              ...runnerUp,
              contextLines: runnerUp.contextLines.slice(0, 25).map((line) => ({
                lineNumber: line.lineNumber,
                text: line.text.slice(0, 800)
              }))
            }
          : null,
        cascadeGroups: cascadeGroups.slice(0, 50),
        cascadeTotalEvents,
        timeline: timeline.slice(0, 60),
        diagnosis: shareDiagnosis,
        diagnosisSource: aiState.status === "ready" ? aiState.data.source : "offline"
      }
    : null;

  async function handleCopyMarkdown(): Promise<void> {
    if (!shareCardPayload) return;
    const md = formatCardAsMarkdown(shareCardPayload, redactionCounts);
    const ok = await copyTextToClipboard(md);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    setCopyStatus(ok ? "copied" : "failed");
    copyTimerRef.current = setTimeout(() => setCopyStatus("idle"), 2000);
  }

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

        <div className="flex flex-wrap items-center gap-2">
          {shareCardPayload && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCopyMarkdown()}
              >
                {copyStatus === "copied" ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    Copied!
                  </>
                ) : copyStatus === "failed" ? (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy failed — retry
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy as Markdown
                  </>
                )}
              </Button>
              <Button type="button" size="sm" onClick={() => setShareOpen(true)}>
                <Share2 className="h-3.5 w-3.5" />
                Share Debug Card
              </Button>
              {fingerprint && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setResolveOpen(true)}
                >
                  <BookmarkCheck className="h-3.5 w-3.5" />
                  Mark Resolved
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {shareCardPayload && (
        <ShareCardModal
          isOpen={shareOpen}
          cardPayload={shareCardPayload}
          redactionSummary={redactionCounts}
          onClose={() => setShareOpen(false)}
        />
      )}

      {fingerprint && trigger && (
        <ResolveModal
          isOpen={resolveOpen}
          fingerprint={fingerprint}
          errorTitle={
            shareDiagnosis?.headline ?? knownError?.title ?? trigger.pattern.signature.slice(0, 120)
          }
          toolHint={analysis.toolHint}
          onClose={() => setResolveOpen(false)}
          onSaved={(saved: FixMemory) => {
            setResolvedSavedBanner(true);
            if (!fingerprint.isLowSpecificity) {
              setMemoryMatch({ matchType: "exact", matches: [saved] });
              setFeedbackGivenId(null);
            }
          }}
        />
      )}

      {resolvedSavedBanner && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <BookmarkCheck className="h-4 w-4 shrink-0" />
            <span>Saved fix note to your local device Fix Memory.</span>
          </div>
          <Link to="/memory" className="font-medium underline hover:no-underline">
            View Fix Memory
          </Link>
        </div>
      )}

      {/* Fix Memory Match Banner */}
      {memoryMatch && memoryMatch.matchType !== "none" && memoryMatch.matches[0] && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/80 p-4 shadow-sm dark:border-indigo-800 dark:bg-indigo-950/50">
          {(() => {
            const topMatch = memoryMatch.matches[0];
            if (!topMatch) return null;
            const ageText = formatRelativeAge(topMatch.createdAt);
            const projectPart = topMatch.projectLabel ? ` in ${topMatch.projectLabel}` : "";
            const alreadyVoted = feedbackGivenId === topMatch.id;

            return (
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <History className="h-4 w-4 text-indigo-700 dark:text-indigo-300" />
                    <span className="text-xs font-semibold uppercase tracking-wide text-indigo-900 dark:text-indigo-200">
                      Fix Memory Match
                    </span>
                    <Badge
                      variant="outline"
                      className="border-indigo-300 bg-white text-indigo-900 dark:border-indigo-700 dark:bg-slate-900 dark:text-indigo-200"
                    >
                      {memoryMatch.matchType === "exact"
                        ? "Exact fingerprint"
                        : `Same error class (${topMatch.classKey ?? "class"})`}
                    </Badge>
                    <span className="text-xs text-indigo-700 dark:text-indigo-300">
                      Worked: {topMatch.workedCount} · Didn&rsquo;t work: {topMatch.failedCount}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    You hit this {ageText}
                    {projectPart}: &ldquo;{topMatch.note}&rdquo;
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={feedbackBusy || alreadyVoted}
                    className="border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-950/60"
                    onClick={() => {
                      setFeedbackBusy(true);
                      void sendFixMemoryFeedback(topMatch.id, true)
                        .then((updated) => {
                          setMemoryMatch((prev) =>
                            prev ? { ...prev, matches: [updated, ...prev.matches.slice(1)] } : prev
                          );
                          setFeedbackGivenId(updated.id);
                        })
                        .finally(() => setFeedbackBusy(false));
                    }}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                    {alreadyVoted ? "Feedback saved" : "Worked again"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={feedbackBusy || alreadyVoted}
                    className="border-rose-300 bg-white text-rose-800 hover:bg-rose-50 dark:border-rose-700 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-950/60"
                    onClick={() => {
                      setFeedbackBusy(true);
                      void sendFixMemoryFeedback(topMatch.id, false)
                        .then((updated) => {
                          setMemoryMatch((prev) =>
                            prev ? { ...prev, matches: [updated, ...prev.matches.slice(1)] } : prev
                          );
                          setFeedbackGivenId(updated.id);
                        })
                        .finally(() => setFeedbackBusy(false));
                    }}
                  >
                    <ThumbsDown className="h-3.5 w-3.5" />
                    Didn&rsquo;t work
                  </Button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Multi-run toggle */}
      {runCount > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-xs shadow-sm">
          <div className="flex items-center gap-2">
            <RotateCw className="h-4 w-4 text-[var(--muted-foreground)]" />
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
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>Log start looks cut off:</strong> This log starts mid-stack trace or was
            trimmed, so the true initial trigger may have happened before the visible lines.
          </div>
        </div>
      )}

      {analysis.usedLineOrderFallback && (
        <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-950 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-200">
          <Clock className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>Line-order fallback active:</strong> Reliable timestamps were not found on
            enough events, so trigger ordering and timeline buckets use <strong>line numbers</strong>.
          </div>
        </div>
      )}

      {/* Healthy log state */}
      {!analysis.hasFailure ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 shadow-sm dark:border-emerald-800 dark:bg-emerald-950/50">
          <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200">
            <CheckCircle2 className="h-5 w-5" />
            <h1 className="text-lg font-semibold">No failure found</h1>
          </div>
          <p className="mt-1.5 text-sm text-emerald-800 dark:text-emerald-300">
            No fatal or error events were detected in this log.{" "}
            {topPatterns.length > 0
              ? `Found ${topPatterns.length} non-fatal warning pattern(s) below.`
              : "All events look healthy."}
          </p>
        </div>
      ) : (
        trigger && (
          <>
            {/* Progressive AI Diagnosis Card */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <h2 className="text-sm font-semibold">Plain-English Diagnosis</h2>
                  {aiState.status === "ready" && (
                    <>
                      <Badge
                        variant="outline"
                        className={
                          aiState.data.source === "ai"
                            ? "border-indigo-300 bg-indigo-50 text-indigo-900 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200"
                            : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200"
                        }
                      >
                        {aiState.data.source === "ai" ? "Gemini AI" : "Offline Fallback"}
                      </Badge>
                      {aiState.data.cached && <Badge variant="secondary">Cached</Badge>}
                    </>
                  )}
                </div>

                {(aiState.status === "error" ||
                  (aiState.status === "ready" && aiState.data.source === "fallback")) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setAiRetryNonce((n) => n + 1)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry AI Diagnosis
                  </Button>
                )}
              </div>

              {aiState.status === "loading" && (
                <div className="mt-3 space-y-1.5 text-xs text-[var(--muted-foreground)]">
                  <div className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-indigo-600 dark:text-indigo-400" />
                    <span>
                      Sending scrubbed shortlist (top {analysis.candidates.length} candidate(s)) for
                      AI explanation... Deterministic trigger results below are ready.
                    </span>
                  </div>
                  {aiSlowWake && (
                    <div className="text-[11px] text-sky-700 dark:text-sky-300">
                      Connecting to API server (free-tier instances can take a few seconds to wake
                      up)...
                    </div>
                  )}
                </div>
              )}

              {aiState.status === "error" && (
                <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                  AI API unreachable ({aiState.message}). Showing offline rule-based diagnosis below.
                </div>
              )}

              {aiState.status === "ready" && (
                <div className="mt-3 space-y-3">
                  {aiState.data.source === "fallback" && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                      AI is unconfigured, over daily budget, or unavailable — served deterministic{" "}
                      <code>knownErrors</code> fallback instead.
                    </div>
                  )}

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold">{aiState.data.diagnosis.headline}</h3>
                      <Badge className={confidenceBadgeClass(aiState.data.diagnosis.confidence)}>
                        {aiState.data.diagnosis.confidence} confidence
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">
                      {aiState.data.diagnosis.explanation}
                    </p>
                    <p className="mt-1.5 text-xs text-[var(--muted-foreground)]">
                      <strong>Why this is the trigger:</strong>{" "}
                      {aiState.data.diagnosis.whyThisIsTheTrigger}
                    </p>
                  </div>

                  {aiState.data.diagnosis.evidenceLines.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-[var(--muted-foreground)]">Evidence lines:</span>
                      {aiState.data.diagnosis.evidenceLines.map((ln) => (
                        <Badge key={ln} variant="outline">
                          Line {ln}
                        </Badge>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3.5">
                    <div className="text-xs font-semibold">
                      {aiState.data.source === "ai"
                        ? "Suggested fixes (AI-generated, double-check before running)"
                        : "Suggested fixes (Rule-based fallback)"}
                    </div>
                    <ul className="space-y-2 text-xs">
                      {aiState.data.diagnosis.fixes.map((fix, idx) => (
                        <li
                          key={idx}
                          className="rounded-md border border-[var(--border)] bg-[var(--card)] p-2.5"
                        >
                          <div>{fix.step}</div>
                          {fix.command && (
                            <div className="mt-1.5 flex items-center gap-1.5 rounded bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-slate-100">
                              <Terminal className="h-3 w-3 shrink-0 text-slate-400" />
                              <span>{fix.command}</span>
                            </div>
                          )}
                          {fix.caution && (
                            <div className="mt-1 text-[11px] text-amber-800 dark:text-amber-300">
                              Caution: {fix.caution}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>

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
                  <h1 className="pt-1 text-lg font-semibold">
                    {knownError ? knownError.title : "Primary Failure Trigger"}
                  </h1>
                </div>
              </div>

              <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--muted)] px-3.5 py-2.5 font-mono text-xs">
                {trigger.pattern.sample}
              </div>

              <ContextLinesBlock candidate={trigger} />

              {knownError && (
                <div className="mt-5 rounded-lg border border-[var(--border)] bg-[var(--muted)] p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Wrench className="h-4 w-4 text-[var(--muted-foreground)]" />
                    Offline Rule Reference ({knownError.classKey})
                  </div>
                  <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">
                    {knownError.summary}
                  </p>
                  <p className="mt-1.5 text-xs text-[var(--muted-foreground)]">
                    <strong>Common cause:</strong> {knownError.whyItHappens}
                  </p>
                </div>
              )}
            </div>

            {/* Runner-up Candidate */}
            {runnerUp && (
              <div
                className={`rounded-xl border p-4 shadow-sm ${
                  analysis.ruleConfidence === "low"
                    ? "border-amber-300 bg-amber-50/50 dark:border-amber-700 dark:bg-amber-950/30"
                    : "border-[var(--border)] bg-[var(--card)]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                      Runner-Up Candidate
                    </span>
                    <Badge className={severityBadgeClass(runnerUp.pattern.severity)}>
                      {runnerUp.pattern.severity}
                    </Badge>
                    <span className="text-xs text-[var(--muted-foreground)]">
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
                <div className="mt-2 font-mono text-xs">{runnerUp.pattern.sample}</div>
                {runnerUpExpanded && <ContextLinesBlock candidate={runnerUp} />}
              </div>
            )}

            {/* Independent Secondary Trigger */}
            {independentSecondaryTrigger && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                    Second Independent Trigger
                  </span>
                  <Badge className={severityBadgeClass(independentSecondaryTrigger.pattern.severity)}>
                    {independentSecondaryTrigger.pattern.severity}
                  </Badge>
                  <span className="text-xs text-[var(--muted-foreground)]">
                    Line {independentSecondaryTrigger.pattern.firstLine} · Score{" "}
                    {independentSecondaryTrigger.score}
                  </span>
                </div>
                <div className="mt-2 font-mono text-xs">
                  {independentSecondaryTrigger.pattern.sample}
                </div>
              </div>
            )}
          </>
        )
      )}

      {/* Recharts Error-Spike Timeline */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold">Error-Spike Timeline</h2>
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
              <Layers className="h-4 w-4 text-[var(--muted-foreground)]" />
              <span className="text-sm font-semibold">
                Cascading Symptoms ({cascadeTotalEvents} downstream event
                {cascadeTotalEvents === 1 ? "" : "s"} in {cascadeGroups.length} group
                {cascadeGroups.length === 1 ? "" : "s"})
              </span>
            </div>
            {cascadeGroups.length > 0 &&
              (cascadeExpanded ? (
                <ChevronDown className="h-4 w-4 text-[var(--muted-foreground)]" />
              ) : (
                <ChevronRight className="h-4 w-4 text-[var(--muted-foreground)]" />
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
                    className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className={severityBadgeClass(group.severity)}>{group.severity}</Badge>
                      <Badge variant="outline">{group.count}x</Badge>
                      <span className="text-[var(--muted-foreground)]">
                        Lines {group.firstLine}–{group.lastLine}
                      </span>
                    </div>
                    <div className="mt-1.5 font-mono">{group.sample}</div>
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
          <h2 className="mb-3 text-sm font-semibold">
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
                    <span className="text-[var(--muted-foreground)]">
                      Lines {pat.firstLine}–{pat.lastLine}
                    </span>
                  </div>
                  <div className="mt-1 break-words font-mono">{pat.signature}</div>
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
