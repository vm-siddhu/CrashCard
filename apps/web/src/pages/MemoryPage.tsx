import type { FixMemory } from "@crashcard/core";
import {
  ArrowLeft,
  Download,
  History,
  Info,
  Search,
  ThumbsDown,
  ThumbsUp,
  Trash2
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useToast } from "@/components/Toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { deleteFixMemory, listFixMemories } from "@/lib/api";
import { formatRelativeAge, getOrCreateDeviceId } from "@/lib/deviceId";

export function MemoryPage() {
  const { showToast } = useToast();
  const [memories, setMemories] = useState<FixMemory[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filterTag, setFilterTag] = useState("");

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

  const filterOptions = useMemo(() => {
    const tags = new Set<string>();
    for (const item of memories) {
      if (item.projectLabel) tags.add(item.projectLabel);
      if (item.toolHint) tags.add(item.toolHint);
    }
    return Array.from(tags).sort();
  }, [memories]);

  const filteredMemories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return memories.filter((item) => {
      if (filterTag && item.projectLabel !== filterTag && item.toolHint !== filterTag) {
        return false;
      }
      if (!q) return true;
      return (
        item.note.toLowerCase().includes(q) ||
        item.errorTitle.toLowerCase().includes(q) ||
        (item.projectLabel || "").toLowerCase().includes(q)
      );
    });
  }, [memories, query, filterTag]);

  function handleExportJson(): void {
    const payload = {
      exportedAt: new Date().toISOString(),
      deviceId: getOrCreateDeviceId(),
      memories
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `crashcard-fix-memory-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    showToast("Exported Fix Memory JSON");
  }

  async function handleDelete(memoryId: string): Promise<void> {
    setDeletingId(memoryId);
    setErrorMessage(null);
    try {
      await deleteFixMemory(memoryId);
      setMemories((prev) => prev.filter((m) => m.id !== memoryId));
      showToast("Removed saved fix");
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
              <History className="h-5 w-5 text-[var(--accent)]" />
              <h1 className="text-xl font-semibold">Fix Playbook</h1>
            </div>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">
              Past crash fixes saved from this browser. Matching fingerprints surface automatically in the Log Analyzer.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link to="/triage">
              <Button type="button" variant="outline" size="sm">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Log Analyzer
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
              Export JSON
            </Button>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--muted)] px-3.5 py-2.5 text-xs text-[var(--muted-foreground)]">
          <Info className="h-4 w-4 shrink-0 text-[var(--accent)]" />
          <span>
            Saved locally to this browser. Export JSON anytime to back up or share with your team.
          </span>
        </div>
      </div>

      {status === "ready" && memories.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--muted-foreground)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search fixes by error, note, or project..."
              className="h-9 w-full rounded-md border border-[var(--border)] bg-[var(--card)] pl-8 pr-3 text-xs focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          {filterOptions.length > 0 && (
            <select
              value={filterTag}
              onChange={(e) => setFilterTag(e.target.value)}
              aria-label="Filter by project or tool"
              className="h-9 rounded-md border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs"
            >
              <option value="">All projects &amp; tools</option>
              {filterOptions.map((tag) => (
                <option key={tag} value={tag}>{tag}</option>
              ))}
            </select>
          )}
        </div>
      )}

      {errorMessage && (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)] px-4 py-3 text-xs">
          {errorMessage}
        </div>
      )}

      {status === "loading" && (
        <div className="space-y-3">
          {[1, 2, 3].map((k) => (
            <div key={k} className="h-24 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--card)]" />
          ))}
        </div>
      )}

      {status === "ready" && memories.length === 0 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 text-center shadow-sm">
          <p className="text-sm font-medium">No saved fixes yet</p>
          <p className="mt-1 text-xs text-[var(--muted-foreground)]">
            Analyze a crash log in Log Analyzer and click <strong>Mark Resolved</strong> to save your first 1-line fix note.
          </p>
          <div className="mt-4">
            <Link to="/triage">
              <Button type="button" size="sm" className="bg-[var(--accent)] text-[var(--accent-foreground)]">
                Open Log Analyzer
              </Button>
            </Link>
          </div>
        </div>
      )}

      {status === "ready" && memories.length > 0 && filteredMemories.length === 0 && (
        <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center text-xs text-[var(--muted-foreground)]">
          No saved fixes match your current search or filter.
        </div>
      )}

      {status === "ready" && filteredMemories.length > 0 && (
        <div className="space-y-3">
          {filteredMemories.map((item) => (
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
                  <p className="text-sm text-[var(--foreground)]/90">{item.note}</p>
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[var(--muted-foreground)]">
                    <span>Saved {formatRelativeAge(item.createdAt)}</span>
                    <span className="inline-flex items-center gap-1">
                      <ThumbsUp className="h-3 w-3 text-[var(--accent)]" />
                      {item.workedCount} worked
                    </span>
                    <span className="inline-flex items-center gap-1">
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
