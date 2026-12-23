import { getKnownErrorById } from "@crashcard/core";
import { History } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ResolveModal } from "@/components/ResolveModal";
import { ShareCardModal } from "@/components/ShareCardModal";
import { useToast } from "@/components/Toast";
import { TriageDetailTabs } from "@/components/TriageDetailTabs";
import { TriageVerdictCard } from "@/components/TriageVerdictCard";
import { Button } from "@/components/ui/button";
import { sendFixMemoryFeedback } from "@/lib/api";
import { formatRelativeAge } from "@/lib/deviceId";
import {
  copyTextToClipboard,
  downloadMarkdownFile,
  formatForAiAgent,
  formatGitHubIssue,
  formatPostmortemMarkdown,
  formatSlackAlert
} from "@/lib/markdown";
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
  const [shareOpen, setShareOpen] = useState(false);
  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolvedSaved, setResolvedSaved] = useState(false);
  const [savedFixNote, setSavedFixNote] = useState(undefined);
  const { aiState, memoryMatch, fingerprint } = useResultAnalysis(analysisData, retryNonce);

  useEffect(() => {
    setFeedbackState(null);
    setResolvedSaved(false);
    setSavedFixNote(undefined);
  }, [analysisData]);

  const handleFeedback = useCallback(async (id, worked) => {
    setFeedbackState({ id, status: "saving", worked });
    try {
      await sendFixMemoryFeedback(id, worked);
      setFeedbackState({ id, status: "saved", worked });
      showToast(worked ? "Marked fix as worked" : "Marked fix as didn't work");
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

  async function handleCopyForAiAgent() {
    if (!cardPayload) return;
    const ok = await copyTextToClipboard(formatForAiAgent(cardPayload));
    if (ok) showToast("Copied redacted context for AI coding agents");
  }

  async function handleExportFormat(format) {
    if (!cardPayload) return;
    if (format === "github") {
      if (await copyTextToClipboard(formatGitHubIssue(cardPayload, redactionCounts))) {
        showToast("Copied GitHub Issue Markdown");
      }
    } else if (format === "slack") {
      if (await copyTextToClipboard(formatSlackAlert(cardPayload))) {
        showToast("Copied alert for Slack / Discord");
      }
    } else if (format === "postmortem") {
      const note = savedFixNote || memoryMatch?.matches?.[0]?.note;
      const md = formatPostmortemMarkdown(cardPayload, redactionCounts, note);
      downloadMarkdownFile(`crashcard-postmortem-${new Date().toISOString().slice(0, 10)}.md`, md);
      showToast("Downloaded postmortem Markdown");
    }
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
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-300">
              <History className="h-4 w-4 shrink-0" />
              Matched Fix Playbook ({formatRelativeAge(memoryMatch.matches[0].createdAt)}
              {memoryMatch.matches[0].projectLabel ? ` · ${memoryMatch.matches[0].projectLabel}` : ""})
            </span>
            {feedbackState?.id === memoryMatch.matches[0].id && feedbackState.status === "saved" ? (
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                Feedback recorded ({feedbackState.worked ? "Worked" : "Didn't work"})
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={feedbackState?.id === memoryMatch.matches[0].id && feedbackState.status === "saving"}
                  onClick={() => handleFeedback(memoryMatch.matches[0].id, true)}
                >
                  {feedbackState?.id === memoryMatch.matches[0].id && feedbackState.status === "saving" && feedbackState.worked
                    ? "Saving..."
                    : "Worked"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={feedbackState?.id === memoryMatch.matches[0].id && feedbackState.status === "saving"}
                  onClick={() => handleFeedback(memoryMatch.matches[0].id, false)}
                >
                  {feedbackState?.id === memoryMatch.matches[0].id && feedbackState.status === "saving" && !feedbackState.worked
                    ? "Saving..."
                    : "Didn't work"}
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
        canResolve={canResolve}
        resolvedSaved={resolvedSaved}
        onRetryAi={() => setRetryNonce((n) => n + 1)}
        onCopyForAiAgent={handleCopyForAiAgent}
        onExportFormat={handleExportFormat}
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
          onSaved={(mem) => {
            setResolvedSaved(true);
            setSavedFixNote(mem.note);
            showToast("Saved to Fix Playbook");
          }}
        />
      )}
    </div>
  );
}
