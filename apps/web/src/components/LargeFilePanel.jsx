import { CheckCircle2, FileUp, FolderPlus, Loader2, ShieldCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import {
  completeLargeUpload,
  pollUploadUntilDone,
  runUploadWorkerTask,
  startLargeUpload
} from "@/lib/uploadsApi";
import { useWorkspace } from "@/lib/workspaceContext";

export function LargeFilePanel({ file, onSelectFile, onClearFile }) {
  const { showToast } = useToast();
  const { token, projects, selectedId, setSelectedId, handleCreateProject, handleSignOut } = useWorkspace();
  const [newProjectName, setNewProjectName] = useState("");
  const [creating, setCreating] = useState(false);
  const [phase, setPhase] = useState("idle");
  const [progress, setProgress] = useState({ done: 0, total: 0, redactions: 0 });
  const [serverUpload, setServerUpload] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const stopPollRef = useRef(null);

  useEffect(() => () => stopPollRef.current?.(), []);

  async function onInlineCreate(event) {
    event.preventDefault();
    const clean = newProjectName.trim();
    if (!clean) return;
    setCreating(true);
    const created = await handleCreateProject(clean);
    setCreating(false);
    if (created) {
      setNewProjectName("");
      showToast(`Project "${created.name}" created`);
    }
  }

  async function handleUpload() {
    if (!token || !selectedId || !file) return;
    stopPollRef.current?.();
    setErrorMessage(null);
    setServerUpload(null);
    setPhase("scanning");
    setProgress({ done: 0, total: 0, redactions: 0 });

    try {
      let uploadId = "";
      const uploaded = await runUploadWorkerTask(
        file,
        async (ranges) => {
          if (ranges.length === 0) throw new Error("Selected file is empty.");
          setPhase("uploading");
          setProgress({ done: 0, total: ranges.length, redactions: 0 });
          const started = await startLargeUpload(token, { projectId: selectedId, totalParts: ranges.length, fileSizeBytes: file.size });
          uploadId = started.uploadId;
          return started;
        },
        (prog) => setProgress({ done: prog.doneParts, total: prog.totalParts, redactions: prog.totalRedacted })
      );

      setPhase("processing");
      await completeLargeUpload(token, uploadId);
      stopPollRef.current = pollUploadUntilDone(
        token,
        uploadId,
        (u) => { setServerUpload(u); setProgress({ done: u.doneParts, total: u.totalParts, redactions: uploaded.totalRedacted }); },
        (u) => {
          setPhase(u.status === "completed" ? "completed" : "error");
          if (u.status === "completed") showToast("Large log processed into incidents");
          if (u.status === "failed") setErrorMessage(u.error || "Worker failed.");
        },
        (err) => { setPhase("error"); setErrorMessage(err?.message || "Could not check upload status."); }
      );
    } catch (err) {
      if (err?.status === 401) { handleSignOut(); return; }
      setPhase("error");
      setErrorMessage(err instanceof Error ? err.message : "Upload failed.");
    }
  }

  const pct = progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;
  const isBusy = phase === "scanning" || phase === "uploading" || phase === "processing";

  return (
    <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)]">
            <FileUp className="h-4 w-4" /> Streaming upload mode (&gt; 2 MB)
          </span>
          <h2 className="mt-1 text-base font-semibold">
            {file ? `${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)` : "Select a large log file to stream"}
          </h2>
          <p className="text-xs text-[var(--muted-foreground)]">
            Streams chunk by chunk via Web Worker, masks secrets locally, compresses parts, and sends errors to your project inbox.
          </p>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onClearFile} disabled={isBusy}>
          <X className="h-4 w-4" /> Back to text editor
        </Button>
      </div>

      {!file && onSelectFile && (
        <label className="block rounded-lg border border-dashed border-[var(--border)] bg-[var(--muted)] p-4 text-xs">
          <span className="font-medium">Choose a log file (.log or .txt)</span>
          <input
            type="file"
            accept=".log,.txt,text/plain"
            onChange={(e) => { const picked = e.target.files?.[0]; if (picked) onSelectFile(picked); }}
            className="mt-2 block w-full text-xs"
          />
        </label>
      )}

      {!token ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-4 text-xs">
          Sign in on <Link to="/settings" className="font-medium text-[var(--accent)] underline">Settings</Link> to upload files over 2 MB into a project.
        </div>
      ) : projects.length === 0 ? (
        <form onSubmit={onInlineCreate} className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3.5">
          <FolderPlus className="h-4 w-4 text-[var(--accent)]" />
          <input
            type="text"
            required
            maxLength={80}
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            placeholder="Create your first project to upload..."
            className="min-w-[200px] flex-1 rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-xs"
          />
          <Button type="submit" size="sm" disabled={creating} className="bg-[var(--accent)] text-[var(--accent-foreground)]">
            {creating ? "Creating..." : "Create Project"}
          </Button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedId || ""}
            onChange={(e) => setSelectedId(e.target.value)}
            className="h-9 rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 text-xs"
          >
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <Button type="button" onClick={handleUpload} disabled={!file || !selectedId || isBusy} className="bg-[var(--accent)] text-[var(--accent-foreground)]">
            {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            Scrub &amp; upload file
          </Button>
        </div>
      )}

      {phase !== "idle" && (
        <div className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--muted)] p-4 text-xs">
          <div className="flex flex-wrap justify-between gap-2 font-medium">
            <span>Status: {phase}</span>
            <span>{progress.done}/{progress.total} parts ({pct}%) · {progress.redactions} secrets masked locally</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--background)]">
            <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${pct}%` }} />
          </div>
          {serverUpload?.status === "completed" && (
            <div className="flex items-center justify-between pt-1">
              <span className="inline-flex items-center gap-1 font-medium text-[var(--accent)]">
                <CheckCircle2 className="h-4 w-4" /> Processed and parts deleted from storage.
              </span>
              <Link to="/incidents" className="font-medium underline">View incidents</Link>
            </div>
          )}
        </div>
      )}
      {errorMessage && <p className="text-xs text-[var(--muted-foreground)]">{errorMessage}</p>}
    </div>
  );
}
