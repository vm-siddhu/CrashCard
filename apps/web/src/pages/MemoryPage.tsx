import type { FixMemory } from "@crashcard/core";
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  History,
  Loader2,
  ThumbsDown,
  ThumbsUp,
  Trash2
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { deleteFixMemory, listFixMemories } from "@/lib/api";
import { formatRelativeAge, getOrCreateDeviceId } from "@/lib/deviceId";

export function MemoryPage() {
  const [memories, setMemories] = useState<FixMemory[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const deviceId = getOrCreateDeviceId();

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    setErrorMessage(null);

    listFixMemories(controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) return;
        setMemories(rows);
        setStatus("ready");
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setStatus("error");
        setErrorMessage(err instanceof Error ? err.message : "Could not load fix memory.");
      });

    return () => controller.abort();
  }, []);

  function handleExportJson(): void {
    const payload = {
      exportedAt: new Date().toISOString(),
      deviceId,
      memories
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const dayStamp = new Date().toISOString().slice(0, 10);
    anchor.href = url;
    anchor.download = `crashcard-fix-memory-${dayStamp}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  async function handleDelete(memoryId: string): Promise<void> {
    setDeletingId(memoryId);
    setErrorMessage(null);
    try {
      await deleteFixMemory(memoryId);
      setMemories((prev) => prev.filter((m) => m.id !== memoryId));
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Could not delete fix memory.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="space-y-5">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <h1 className="text-xl font-semibold">Fix Memory</h1>
            </div>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">
              Past crash fixes saved from this browser. When you hit a matching fingerprint again,
              CrashCard reminds you on the Results page.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link to="/">
              <Button type="button" variant="outline" size="sm">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Analyze
              </Button>
            </Link>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={memories.length === 0}
              onClick={handleExportJson}
            >
              <Download className="h-3.5 w-3.5" />
              Export my fixes (JSON)
            </Button>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>Anonymous browser-scoped memory:</strong> Fixes are linked to an anonymous{" "}
            <code>X-Device-Id</code> in your browser&rsquo;s <code>localStorage</code>. Clearing
            browser site data resets access to this list, so export a JSON backup anytime.
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200">
          {errorMessage}
        </div>
      )}

      {status === "loading" && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-8 text-center shadow-sm">
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-[var(--muted-foreground)]" />
          <p className="mt-2 text-xs text-[var(--muted-foreground)]">Loading saved fixes...</p>
        </div>
      )}

      {status === "ready" && memories.length === 0 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 text-center shadow-sm">
          <p className="text-sm font-medium">No saved fixes yet</p>
          <p className="mt-1 text-xs text-[var(--muted-foreground)]">
            Analyze a crash log and click <strong>Mark Resolved</strong> on the Results page to
            save your first 1-line fix note.
          </p>
          <div className="mt-4">
            <Link to="/">
              <Button type="button" size="sm">
                Analyze a Crash Log
              </Button>
            </Link>
          </div>
        </div>
      )}

      {status === "ready" && memories.length > 0 && (
        <div className="space-y-3">
          {memories.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{item.errorTitle}</span>
                    {item.classKey && <Badge variant="outline">{item.classKey}</Badge>}
                    {item.projectLabel && <Badge variant="secondary">{item.projectLabel}</Badge>}
                    {item.toolHint && <Badge variant="outline">{item.toolHint}</Badge>}
                  </div>
                  <p className="text-sm text-slate-800 dark:text-slate-200">{item.note}</p>
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[var(--muted-foreground)]">
                    <span>Saved {formatRelativeAge(item.createdAt)}</span>
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <ThumbsUp className="h-3 w-3" />
                      {item.workedCount} worked
                    </span>
                    <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400">
                      <ThumbsDown className="h-3 w-3" />
                      {item.failedCount} failed
                    </span>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={deletingId === item.id}
                  className="border-red-200 text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950/60"
                  onClick={() => void handleDelete(item.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {deletingId === item.id ? "Deleting..." : "Delete"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
