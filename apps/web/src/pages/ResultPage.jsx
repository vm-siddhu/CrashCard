import { getKnownErrorById } from "@crashcard/core";
import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CascadeGroupsCard } from "@/components/CascadeGroupsCard";
import { LogContextViewer } from "@/components/LogContextViewer";
import { ResolveModal } from "@/components/ResolveModal";
import { ResultActionsCard } from "@/components/ResultActionsCard";
import { EmptyResultCard, ResultSummaryCard } from "@/components/ResultSummaryCard";
import { ShareCardModal } from "@/components/ShareCardModal";
import { TimelineChart } from "@/components/TimelineChart";
import { sendFixMemoryFeedback } from "@/lib/api";
import { copyTextToClipboard, formatCardAsMarkdown } from "@/lib/markdown";
import { buildCardPayload, buildFallbackDiagnosis } from "@/lib/resultHelpers";
import { useResultAnalysis } from "@/lib/useResultAnalysis";

export function ResultPage({ analysisData, redactionCounts, isBusy, onChangeRunScope }) {
  const [retryNonce, setRetryNonce] = useState(0);
  const [feedbackState, setFeedbackState] = useState(null);
  const [copyStatus, setCopyStatus] = useState("idle");
  const [shareOpen, setShareOpen] = useState(false);
  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolvedSaved, setResolvedSaved] = useState(false);
  const copyTimerRef = useRef(null);
  const { aiState, memoryMatch, fingerprint } = useResultAnalysis(analysisData, retryNonce);

  useEffect(() => () => { if (copyTimerRef.current) clearTimeout(copyTimerRef.current); }, []);
  useEffect(() => { setFeedbackState(null); setResolvedSaved(false); }, [analysisData]);

  const handleFeedback = useCallback(async (id, worked) => {
    try {
      await sendFixMemoryFeedback(id, worked);
      setFeedbackState({ id, status: "saved" });
    } catch {
      setFeedbackState({ id, status: "error" });
    }
  }, []);

  if (!analysisData) {
    return <EmptyResultCard isBusy={isBusy} />;
  }

  const { analysis, runCount, activeRunScope, independentSecondaryTrigger } = analysisData;
  const knownError = getKnownErrorById(analysis.trigger?.knownErrorId);
  const diagnosis = aiState.status === "ready" ? aiState.data.diagnosis : buildFallbackDiagnosis(analysis, knownError);
  const cardPayload = buildCardPayload(analysis, diagnosis);

  async function handleCopy() {
    if (!cardPayload) return;
    const ok = await copyTextToClipboard(formatCardAsMarkdown(cardPayload, redactionCounts));
    setCopyStatus(ok ? "copied" : "failed");
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopyStatus("idle"), 2000);
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/try" className="inline-flex items-center gap-1.5 text-sm text-[var(--muted-foreground)] hover:text-[var(--foreground)]">
          <ArrowLeft className="h-4 w-4" /> Back to /try
        </Link>
        {runCount > 1 && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[var(--muted-foreground)]">{runCount} runs detected:</span>
            {["last", "all"].map((scope) => (
              <button
                key={scope}
                type="button"
                onClick={() => onChangeRunScope(scope)}
                className={`rounded border px-2.5 py-1 ${
                  activeRunScope === scope
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                    : "border-[var(--border)]"
                }`}
              >
                {scope === "last" ? "Last run" : "All runs"}
              </button>
            ))}
          </div>
        )}
      </div>

      <ResultSummaryCard
        trigger={analysis.trigger}
        runnerUp={analysis.runnerUp}
        knownError={knownError}
        diagnosis={diagnosis}
        ruleConfidence={analysis.ruleConfidence}
        toolHint={analysis.toolHint}
        aiStatus={aiState.status}
        independentSecondary={independentSecondaryTrigger}
        onRetryAi={() => setRetryNonce((n) => n + 1)}
      />

      {analysis.timeline.length > 0 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
          <h2 className="text-sm font-semibold">Error timeline</h2>
          <TimelineChart timeline={analysis.timeline} usedLineOrderFallback={analysis.usedLineOrderFallback} />
        </div>
      )}

      {analysis.trigger && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
          <h2 className="text-sm font-semibold">Trigger log lines (scrubbed)</h2>
          <LogContextViewer contextLines={analysis.trigger.contextLines} triggerLine={analysis.trigger.pattern.firstLine} />
        </div>
      )}

      {diagnosis && (
        <ResultActionsCard
          diagnosis={diagnosis}
          isAiSource={aiState.status === "ready" && aiState.data.source === "ai"}
          memoryMatch={memoryMatch}
          feedbackState={feedbackState}
          onFeedback={handleFeedback}
          copyStatus={copyStatus}
          onCopyMarkdown={handleCopy}
          onOpenShare={() => setShareOpen(true)}
          onOpenResolve={() => setResolveOpen(true)}
          canResolve={Boolean(fingerprint && !fingerprint.isLowSpecificity)}
          resolvedSaved={resolvedSaved}
        />
      )}

      <CascadeGroupsCard
        cascadeGroups={analysis.cascadeGroups}
        cascadeTotalEvents={analysis.cascadeTotalEvents}
      />

      {cardPayload && (
        <ShareCardModal
          isOpen={shareOpen}
          cardPayload={cardPayload}
          redactionSummary={redactionCounts}
          onClose={() => setShareOpen(false)}
        />
      )}
      {fingerprint && analysis.trigger && (
        <ResolveModal
          isOpen={resolveOpen}
          fingerprint={fingerprint}
          errorTitle={diagnosis?.headline || analysis.trigger.pattern.sample}
          toolHint={analysis.toolHint}
          onClose={() => setResolveOpen(false)}
          onSaved={() => setResolvedSaved(true)}
        />
      )}
    </section>
  );
}
