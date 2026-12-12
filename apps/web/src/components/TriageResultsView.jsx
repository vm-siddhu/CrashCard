import { getKnownErrorById } from "@crashcard/core";
import { History } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ResolveModal } from "@/components/ResolveModal";
import { ShareCardModal } from "@/components/ShareCardModal";
import { useToast } from "@/components/Toast";
import { TriageDetailTabs } from "@/components/TriageDetailTabs";
import { TriageVerdictCard } from "@/components/TriageVerdictCard";
import { Button } from "@/components/ui/button";
import { sendFixMemoryFeedback } from "@/lib/api";
import { formatRelativeAge } from "@/lib/deviceId";
import { copyTextToClipboard, formatCardAsMarkdown } from "@/lib/markdown";
import { buildCardPayload, buildFallbackDiagnosis, sanitizeDiagnosis } from "@/lib/resultHelpers";
import { useResultAnalysis } from "@/lib/useResultAnalysis";

export function TriageResultsView({
  analysisData,
  redactionCounts,
  onChangeRunScope,
  onReset
}) {
  const { showToast } = useToast();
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
      showToast("Fix Memory feedback saved");
    } catch {
      setFeedbackState({ id, status: "error" });
    }
  }, [showToast]);

  const { analysis, runCount, activeRunScope, independentSecondaryTrigger } = analysisData;
  const knownError = getKnownErrorById(analysis.trigger?.knownErrorId);
  const rawDiagnosis =
    aiState.status === "ready" ? aiState.data.diagnosis : buildFallbackDiagnosis(analysis, knownError);
  const diagnosis = sanitizeDiagnosis(rawDiagnosis);
  const cardPayload = buildCardPayload(analysis, diagnosis);
  const canResolve = Boolean(fingerprint && !fingerprint.isLowSpecificity);

  async function handleCopy() {
    if (!cardPayload) return;
    const ok = await copyTextToClipboard(formatCardAsMarkdown(cardPayload, redactionCounts));
    setCopyStatus(ok ? "copied" : "failed");
    if (ok) showToast("Copied Markdown report");
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopyStatus("idle"), 2000);
  }

  return (
    <div className="space-y-5">
      {runCount > 1 && (
        <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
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

      {memoryMatch && memoryMatch.matchType !== "none" && memoryMatch.matches[0] && (
        <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-medium">
              <History className="h-4 w-4 text-[var(--accent)]" />
              Matched Fix Memory ({formatRelativeAge(memoryMatch.matches[0].createdAt)}
              {memoryMatch.matches[0].projectLabel ? ` · ${memoryMatch.matches[0].projectLabel}` : ""})
            </span>
            {feedbackState?.id === memoryMatch.matches[0].id && feedbackState.status === "saved" ? (
              <span className="text-xs font-medium text-[var(--accent)]">Feedback recorded</span>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => handleFeedback(memoryMatch.matches[0].id, true)}>
                  Worked again
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => handleFeedback(memoryMatch.matches[0].id, false)}>
                  Didn&apos;t work
                </Button>
              </div>
            )}
          </div>
          <p className="mt-1.5 text-sm">{memoryMatch.matches[0].note}</p>
          {feedbackState?.id === memoryMatch.matches[0].id && feedbackState.status === "error" && (
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">Could not save feedback right now.</p>
          )}
        </div>
      )}

      <TriageVerdictCard
        trigger={analysis.trigger}
        diagnosis={diagnosis}
        ruleConfidence={analysis.ruleConfidence}
        toolHint={analysis.toolHint}
        aiStatus={aiState.status}
        copyStatus={copyStatus}
        canResolve={canResolve}
        resolvedSaved={resolvedSaved}
        onRetryAi={() => setRetryNonce((n) => n + 1)}
        onCopyMarkdown={handleCopy}
        onOpenShare={() => setShareOpen(true)}
        onOpenResolve={() => setResolveOpen(true)}
        onReset={onReset}
      />

      <TriageDetailTabs
        analysis={analysis}
        knownError={knownError}
        diagnosis={diagnosis}
        isAiSource={aiState.status === "ready" && aiState.data.source === "ai"}
        independentSecondary={independentSecondaryTrigger}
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
          onSaved={() => { setResolvedSaved(true); showToast("Saved to Fix Memory"); }}
        />
      )}
    </div>
  );
}
