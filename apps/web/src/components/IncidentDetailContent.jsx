import { computeTriggerFingerprint, matchKnownError } from "@crashcard/core";
import { BookmarkCheck, Check, Copy } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { severityBadgeClass } from "@/components/DiagnosisCard";
import { IncidentEventsList } from "@/components/IncidentEventsList";
import { IncidentEvidenceCard } from "@/components/IncidentEvidenceCard";
import { IncidentFixesPanel } from "@/components/IncidentFixesPanel";
import { LogContextViewer } from "@/components/LogContextViewer";
import { ResolveModal } from "@/components/ResolveModal";
import { useToast } from "@/components/Toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { copyTextToClipboard } from "@/lib/markdown";
import { sanitizeUserFacingCopy } from "@/lib/resultHelpers";

export function IncidentDetailContent({
  detail,
  isUpdating,
  onStatusChange,
  onAddFix
}) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState("root");
  const [resolveOpen, setResolveOpen] = useState(false);
  const [fingerprint, setFingerprint] = useState(null);
  const [copiedCmdIdx, setCopiedCmdIdx] = useState(null);

  const { incident, events = [], release, evidence, relatedEvents = [], fixes = [] } = detail;
  const known = useMemo(() => matchKnownError(incident.title), [incident.title]);

  useEffect(() => {
    computeTriggerFingerprint({
      sample: incident.title,
      signature: incident.fingerprint,
      classKey: known?.classKey || null
    })
      .then(setFingerprint)
      .catch(() => {});
  }, [incident.title, incident.fingerprint, known]);

  const contextLines = useMemo(() => {
    const rawBlock = events[0]
      ? [events[0].message, events[0].stack].filter(Boolean).join("\n")
      : incident.title;
    return rawBlock.split(/\r?\n/).map((text, idx) => ({ lineNumber: idx + 1, text }));
  }, [events, incident.title]);

  const cause = incident.cause;
  const fixesToTry = cause?.fixes?.length
    ? cause.fixes
    : known?.suggestedFixes || [{ step: "Inspect the redacted stack trace and recent deploys." }];

  const tabs = [
    { id: "root", label: "Root Cause" },
    { id: "logs", label: "Redacted Log" },
    { id: "fixes", label: "Recommended Fixes" },
    { id: "related", label: `Related Errors (${relatedEvents.length || events.length})` }
  ];

  async function handleCopyCmd(idx, cmd) {
    if (await copyTextToClipboard(cmd)) {
      setCopiedCmdIdx(idx);
      showToast("Command copied");
      setTimeout(() => setCopiedCmdIdx(null), 1800);
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={severityBadgeClass(incident.severity)}>{incident.severity}</Badge>
            <Badge variant="outline" className="font-mono">{incident.count.toLocaleString()}x</Badge>
            <Badge variant="outline">Last seen {new Date(incident.lastSeen).toLocaleString()}</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Incident status"
              disabled={isUpdating}
              value={incident.status}
              onChange={(e) => onStatusChange(e.target.value)}
              className="h-8 rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 text-xs font-medium capitalize"
            >
              <option value="open">Open</option>
              <option value="investigating">Investigating</option>
              <option value="resolved">Resolved</option>
              <option value="ignored">Ignored</option>
            </select>

            {fingerprint && (
              <Button
                type="button"
                size="sm"
                variant={incident.status === "resolved" ? "default" : "outline"}
                onClick={() => setResolveOpen(true)}
                className={incident.status === "resolved" ? "bg-[var(--accent)] text-[var(--accent-foreground)]" : ""}
              >
                <BookmarkCheck className="h-3.5 w-3.5" />
                Save Fix to Playbook
              </Button>
            )}
          </div>
        </div>

        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">Root Cause</h2>
          <h1 className="mt-1 text-lg font-semibold">
            {sanitizeUserFacingCopy(cause?.headline || known?.title || incident.title)}
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            {sanitizeUserFacingCopy(cause?.explanation || known?.summary || incident.title)}
          </p>
        </div>
      </div>

      <div role="tablist" className="flex flex-wrap gap-1 rounded-xl border border-[var(--border)] bg-[var(--card)] p-1.5">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              activeTab === tab.id ? "bg-[var(--muted)] text-[var(--foreground)] shadow-sm" : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "root" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">Why This Triggered</h3>
            <p className="mt-1 text-sm">
              {sanitizeUserFacingCopy(
                cause?.whyThisIsTheTrigger || `First detected at ${new Date(incident.firstSeen).toLocaleString()} and grouped automatically.`
              )}
            </p>
            {known && <p className="mt-1 text-xs text-[var(--muted-foreground)]">Matched Pattern: <span className="font-mono">{known.classKey}</span></p>}
          </div>
          <IncidentEvidenceCard release={release} evidence={evidence} />
        </div>
      )}

      {activeTab === "logs" && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
          <LogContextViewer contextLines={contextLines} triggerLine={1} />
        </div>
      )}

      {activeTab === "fixes" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">Recommended Fixes</h3>
            <ul className="space-y-2.5 text-sm">
              {fixesToTry.map((fix, idx) => (
                <li key={idx} className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3">
                  <p>{fix.step}</p>
                  {fix.command && (
                    <div className="relative mt-2">
                      <pre className="overflow-x-auto rounded border border-zinc-800 bg-zinc-950 py-1.5 pl-3 pr-16 font-mono text-xs text-zinc-100">{fix.command}</pre>
                      <button type="button" onClick={() => handleCopyCmd(idx, fix.command)} className="absolute right-2 top-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-200">
                        {copiedCmdIdx === idx ? <Check className="inline h-3 w-3" /> : <Copy className="inline h-3 w-3" />} {copiedCmdIdx === idx ? "Copied" : "Copy"}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
          <IncidentFixesPanel fixes={fixes} onAddFix={onAddFix} />
        </div>
      )}

      {activeTab === "related" && <IncidentEventsList events={events} relatedEvents={relatedEvents} />}

      {fingerprint && (
        <ResolveModal
          isOpen={resolveOpen}
          fingerprint={fingerprint}
          errorTitle={cause?.headline || incident.title}
          onClose={() => setResolveOpen(false)}
          onSaved={async (mem) => {
            await onAddFix(mem.note).catch(() => {});
            showToast("Saved fix to Fix Playbook");
          }}
        />
      )}
    </div>
  );
}
