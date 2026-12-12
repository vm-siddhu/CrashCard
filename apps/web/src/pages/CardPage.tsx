import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  Layers,
  Loader2,
  ShieldCheck,
  Trash2
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { DiagnosisCard, severityBadgeClass } from "@/components/DiagnosisCard";
import { LogContextViewer } from "@/components/LogContextViewer";
import { TimelineChart } from "@/components/TimelineChart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  deleteDebugCard,
  fetchDebugCard,
  getCardDeleteToken,
  removeCardDeleteToken,
  type DebugCardApiResponse
} from "@/lib/api";
import {
  copyTextToClipboard,
  formatCardAsMarkdown,
  formatRedactionBadgeText
} from "@/lib/markdown";

export function CardPage() {
  const { id } = useParams<{ id: string }>();

  const [card, setCard] = useState<DebugCardApiResponse | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "not_found" | "deleted" | "error">(
    "loading"
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [cascadeExpanded, setCascadeExpanded] = useState(false);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const deleteToken = id ? getCardDeleteToken(id) : null;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!id) {
      setStatus("not_found");
      return;
    }

    const controller = new AbortController();
    setStatus("loading");
    setErrorMessage(null);

    fetchDebugCard(id, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        if (!data) {
          setCard(null);
          setStatus("not_found");
          return;
        }
        setCard(data);
        setStatus("ready");
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setStatus("error");
        setErrorMessage(err instanceof Error ? err.message : "Failed to load debug card.");
      });

    return () => controller.abort();
  }, [id]);

  async function handleCopyMarkdown(): Promise<void> {
    if (!card) return;
    const md = formatCardAsMarkdown(card.payload, card.redactionSummary, window.location.href);
    const ok = await copyTextToClipboard(md);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    setCopyStatus(ok ? "copied" : "failed");
    copyTimerRef.current = setTimeout(() => setCopyStatus("idle"), 2000);
  }

  async function handleDeleteCard(): Promise<void> {
    if (!id || !deleteToken) return;
    setIsDeleting(true);
    setErrorMessage(null);

    try {
      await deleteDebugCard(id, deleteToken);
      removeCardDeleteToken(id);
      setCard(null);
      setStatus("deleted");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to delete debug card.");
    } finally {
      setIsDeleting(false);
    }
  }

  if (status === "loading") {
    return (
      <section className="mx-auto max-w-3xl rounded-xl border border-[var(--border)] bg-[var(--card)] p-8 text-center shadow-sm">
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-slate-600" />
        <p className="mt-2 text-sm text-slate-600">Loading shared debug card...</p>
      </section>
    );
  }

  if (status === "not_found" || status === "deleted") {
    return (
      <section className="mx-auto max-w-xl rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
          <h1 className="text-lg font-semibold">
            {status === "deleted" ? "Debug card deleted" : "Debug card not found or expired"}
          </h1>
        </div>
        <p className="mt-2 text-sm text-[var(--muted-foreground)]">
          {status === "deleted"
            ? "This debug card has been permanently removed."
            : "This shareable link does not exist, has expired, or was deleted by its creator."}
        </p>
        <div className="mt-4">
          <Link to="/">
            <Button type="button" size="sm">
              <ArrowLeft className="h-4 w-4" />
              Analyze a Crash Log
            </Button>
          </Link>
        </div>
      </section>
    );
  }

  if (status === "error" || !card) {
    return (
      <section className="mx-auto max-w-xl rounded-xl border border-red-200 bg-red-50 p-6 shadow-sm">
        <h1 className="text-base font-semibold text-red-900">Unable to load debug card</h1>
        <p className="mt-1 text-xs text-red-800">{errorMessage ?? "Unexpected error."}</p>
        <div className="mt-4">
          <Link to="/">
            <Button type="button" variant="outline" size="sm">
              Go Home
            </Button>
          </Link>
        </div>
      </section>
    );
  }

  const { payload, redactionSummary, expiresAt, viewCount } = card;
  const { trigger, diagnosis, cascadeGroups, cascadeTotalEvents, timeline } = payload;

  return (
    <section className="mx-auto max-w-3xl space-y-4">
      {/* Top Action & Privacy Bar */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200">
              <ShieldCheck className="mr-1 h-3 w-3" />
              {formatRedactionBadgeText(redactionSummary)}
            </Badge>
            {payload.toolHint && <Badge variant="secondary">{payload.toolHint}</Badge>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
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

            {deleteToken && !confirmDelete && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-red-300 text-red-700 hover:bg-red-50"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete this card
              </Button>
            )}
          </div>
        </div>

        {confirmDelete && deleteToken && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
            <span>Permanently delete this shared debug card?</span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isDeleting}
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isDeleting}
                className="bg-red-600 text-white hover:bg-red-700"
                onClick={() => void handleDeleteCard()}
              >
                {isDeleting ? "Deleting..." : "Confirm Delete"}
              </Button>
            </div>
          </div>
        )}

        {errorMessage && (
          <div className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {errorMessage}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <CalendarClock className="h-3.5 w-3.5" />
            Expires {new Date(expiresAt).toLocaleDateString()}
          </span>
          <span className="inline-flex items-center gap-1">
            <Eye className="h-3.5 w-3.5" />
            {viewCount} view{viewCount === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      {/* Diagnosis & Local-Only Interactive Checklist */}
      {diagnosis && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
          <DiagnosisCard
            diagnosis={diagnosis}
            fixesLabel={
              payload.diagnosisSource === "ai"
                ? "Suggested fixes (AI-generated, double-check before running)"
                : "Suggested fix checklist"
            }
            severity={trigger.pattern.severity}
            classKey={trigger.pattern.classKey}
            headingAs="h1"
            interactiveChecklist
            checkedSteps={checkedSteps}
            onToggleStep={(idx) =>
              setCheckedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }))
            }
          />
        </div>
      )}

      {/* Scrubbed Trigger Context */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            Scrubbed Trigger Context (Line {trigger.pattern.firstLine})
          </h2>
          <span className="text-xs text-[var(--muted-foreground)]">Plain text · Secrets masked</span>
        </div>

        <LogContextViewer
          contextLines={trigger.contextLines}
          triggerLine={trigger.pattern.firstLine}
        />
      </div>

      {/* Timeline */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold">Error-Spike Timeline</h2>
        <TimelineChart
          timeline={timeline}
          usedLineOrderFallback={payload.usedLineOrderFallback}
        />
      </div>

      {/* Collapsed Cascade */}
      {cascadeGroups.length > 0 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
          <button
            type="button"
            onClick={() => setCascadeExpanded((prev) => !prev)}
            className="flex w-full items-center justify-between text-left"
          >
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[var(--muted-foreground)]" />
              <span className="text-sm font-semibold">
                Cascading Symptoms ({cascadeTotalEvents} event{cascadeTotalEvents === 1 ? "" : "s"}{" "}
                in {cascadeGroups.length} group{cascadeGroups.length === 1 ? "" : "s"})
              </span>
            </div>
            {cascadeExpanded ? (
              <ChevronDown className="h-4 w-4 text-[var(--muted-foreground)]" />
            ) : (
              <ChevronRight className="h-4 w-4 text-[var(--muted-foreground)]" />
            )}
          </button>

          {cascadeExpanded && (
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
                  <div className="mt-1.5 break-words font-mono">{group.sample}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
