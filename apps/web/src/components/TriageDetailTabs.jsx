import { AlertTriangle, Check, ChevronDown, ChevronRight, Copy } from "lucide-react";
import { useState } from "react";
import { CascadeGroupsCard } from "@/components/CascadeGroupsCard";
import { LogContextViewer } from "@/components/LogContextViewer";
import { TimelineChart } from "@/components/TimelineChart";
import { useToast } from "@/components/Toast";
import { copyTextToClipboard } from "@/lib/markdown";
import { sanitizeUserFacingCopy } from "@/lib/resultHelpers";

export function TriageDetailTabs({
  analysis,
  knownError,
  diagnosis,
  isAiSource,
  independentSecondary
}) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState("root");
  const [showRunnerUp, setShowRunnerUp] = useState(false);
  const [checkedSteps, setCheckedSteps] = useState({});
  const [copiedCmdIdx, setCopiedCmdIdx] = useState(null);

  const tabs = [
    { id: "root", label: "Root Cause & Timeline" },
    { id: "logs", label: "Redacted Log" },
    { id: "fixes", label: "Recommended Fixes" },
    { id: "cascades", label: `Related Errors (${analysis.cascadeGroups.length})` }
  ];

  async function handleCopyCommand(idx, command) {
    const ok = await copyTextToClipboard(command);
    if (ok) {
      setCopiedCmdIdx(idx);
      showToast("Command copied");
      setTimeout(() => setCopiedCmdIdx(null), 1800);
    }
  }

  return (
    <div className="space-y-4">
      <div role="tablist" className="flex flex-wrap gap-1 rounded-xl border border-[var(--border)] bg-[var(--card)] p-1.5">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={activeTab === tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === tab.id
                ? "bg-[var(--muted)] text-[var(--foreground)] shadow-sm"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "root" && (
        <div className="space-y-4">
          {analysis.trigger && diagnosis && (
            <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                Why This Triggered
              </h2>
              <p className="text-sm">{sanitizeUserFacingCopy(diagnosis.whyThisIsTheTrigger)}</p>
              {knownError && (
                <p className="text-xs text-[var(--muted-foreground)]">
                  Matched Pattern: <span className="font-mono">{knownError.classKey}</span>
                </p>
              )}
              {independentSecondary && (
                <p className="text-xs text-[var(--muted-foreground)]">
                  Secondary unrelated error also appeared at line {independentSecondary.pattern.firstLine}: {independentSecondary.pattern.sample}
                </p>
              )}
              {analysis.runnerUp && (
                <div className="border-t border-[var(--border)] pt-3">
                  <button
                    type="button"
                    onClick={() => setShowRunnerUp((s) => !s)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:underline"
                  >
                    {showRunnerUp ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                    Runner-up candidate (Line {analysis.runnerUp.pattern.firstLine})
                  </button>
                  {showRunnerUp && (
                    <p className="mt-2 rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3 font-mono text-xs">
                      {analysis.runnerUp.pattern.sample}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {analysis.timeline.length > 0 && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
              <h2 className="text-sm font-semibold">Error timeline</h2>
              <TimelineChart timeline={analysis.timeline} usedLineOrderFallback={analysis.usedLineOrderFallback} />
            </div>
          )}
        </div>
      )}

      {activeTab === "logs" && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Redacted Log Explorer</h2>
            <span className="text-xs text-[var(--muted-foreground)]">Click any masked tag to inspect its category</span>
          </div>
          {analysis.trigger ? (
            <LogContextViewer contextLines={analysis.trigger.contextLines} triggerLine={analysis.trigger.pattern.firstLine} />
          ) : (
            <p className="text-sm text-[var(--muted-foreground)]">No error trigger lines extracted.</p>
          )}
        </div>
      )}

      {activeTab === "fixes" && diagnosis && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              Recommended Fixes
            </h2>
            <span className="text-xs text-[var(--muted-foreground)]">
              {isAiSource ? "AI-generated — double-check before running" : "Offline rule guidance"}
            </span>
          </div>
          <ul className="space-y-2.5">
            {diagnosis.fixes.map((fix, idx) => (
              <li key={idx} className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3.5">
                <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    checked={Boolean(checkedSteps[idx])}
                    onChange={() => setCheckedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                    className="mt-1 h-4 w-4 rounded accent-[var(--accent)]"
                  />
                  <span className={checkedSteps[idx] ? "line-through opacity-60" : ""}>{fix.step}</span>
                </label>
                {fix.command && (
                  <div className="relative mt-2">
                    <pre className="overflow-x-auto rounded-md border border-zinc-800 bg-zinc-950 py-2 pl-3 pr-16 font-mono text-xs text-zinc-100">
                      {fix.command}
                    </pre>
                    <button
                      type="button"
                      onClick={() => handleCopyCommand(idx, fix.command)}
                      className="absolute right-2 top-1.5 inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-200 hover:border-[var(--accent)]"
                    >
                      {copiedCmdIdx === idx ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedCmdIdx === idx ? "Copied" : "Copy"}
                    </button>
                  </div>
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
      )}

      {activeTab === "cascades" && (
        analysis.cascadeGroups.length > 0 ? (
          <CascadeGroupsCard cascadeGroups={analysis.cascadeGroups} cascadeTotalEvents={analysis.cascadeTotalEvents} />
        ) : (
          <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-sm text-[var(--muted-foreground)]">
            No related downstream errors were collapsed for this log.
          </div>
        )
      )}
    </div>
  );
}
