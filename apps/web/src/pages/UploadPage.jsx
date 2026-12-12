import { CheckCircle2, FileUp, Loader2, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { listProjects } from "@/lib/api";
import { clearAuthSession, loadAuthSession } from "@/lib/authStorage";
import {
  completeLargeUpload,
  pollUploadUntilDone,
  runUploadWorkerTask,
  startLargeUpload
} from "@/lib/uploadsApi";

export function UploadPage() {
  const [session, setSession] = useState(() => loadAuthSession());
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState("");
  const [file, setFile] = useState(null);
  const [phase, setPhase] = useState("idle");
  const [progress, setProgress] = useState({ done: 0, total: 0, redactions: 0 });
  const [serverUpload, setServerUpload] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const stopPollRef = useRef(null);

  useEffect(() => () => stopPollRef.current?.(), []);

  useEffect(() => {
    if (!session?.accessToken) return;
    let cancelled = false;
    listProjects(session.accessToken)
      .then((loaded) => {
        if (cancelled) return;
        setProjects(loaded);
        if (loaded[0]?.id) setProjectId((prev) => prev || loaded[0].id);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 401) { clearAuthSession(); setSession(null); }
        else setErrorMessage(err?.message || "Could not load projects.");
      });
    return () => { cancelled = true; };
  }, [session?.accessToken]);

  async function handleUpload() {
    if (!session?.accessToken || !projectId || !file) return;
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
          const started = await startLargeUpload(session.accessToken, { projectId, totalParts: ranges.length, fileSizeBytes: file.size });
          uploadId = started.uploadId;
          return started;
        },
        (prog) => setProgress({ done: prog.doneParts, total: prog.totalParts, redactions: prog.totalRedacted })
      );

      setPhase("processing");
      await completeLargeUpload(session.accessToken, uploadId);
      stopPollRef.current = pollUploadUntilDone(
        session.accessToken,
        uploadId,
        (u) => { setServerUpload(u); setProgress({ done: u.doneParts, total: u.totalParts, redactions: uploaded.totalRedacted }); },
        (u) => { setPhase(u.status === "completed" ? "completed" : "error"); if (u.status === "failed") setErrorMessage(u.error || "Worker failed."); },
        (err) => { setPhase("error"); setErrorMessage(err?.message || "Could not check upload status."); }
      );
    } catch (err) {
      if (err?.status === 401) { clearAuthSession(); setSession(null); return; }
      setPhase("error");
      setErrorMessage(err instanceof Error ? err.message : "Upload failed.");
    }
  }

  if (!session?.accessToken) {
    return (
      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <h1 className="text-lg font-semibold">Large file upload</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">Sign in on Settings to upload log files into a project.</p>
        <Link to="/settings" className="mt-4 inline-block"><Button type="button" variant="outline">Go to Settings</Button></Link>
      </section>
    );
  }

  const pct = progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;
  const isBusy = phase === "scanning" || phase === "uploading" || phase === "processing";

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <h1 className="flex items-center gap-2 text-lg font-semibold">
          <FileUp className="h-5 w-5 text-[var(--accent)]" />
          Upload a large log file
        </h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Streams line by line in your browser, hides secrets before compressing each part, keeps private key blocks together, and removes parts after worker grouping.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium">
            Project
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 py-2 text-sm">
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium">
            Log file
            <input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-sm" />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button type="button" onClick={handleUpload} disabled={!file || !projectId || isBusy}>
            {isBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2 h-4 w-4" />}
            Scrub &amp; upload file
          </Button>
          {file && <span className="text-xs text-[var(--muted-foreground)]">{(file.size / (1024 * 1024)).toFixed(2)} MB selected</span>}
        </div>

        {phase !== "idle" && (
          <div className="mt-5 space-y-2 rounded-lg border border-[var(--border)] bg-[var(--muted)] p-4 text-xs">
            <div className="flex justify-between font-medium">
              <span>Status: {phase}</span>
              <span>{progress.done}/{progress.total} parts ({pct}%) · {progress.redactions} secrets hidden locally</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[var(--background)]">
              <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${pct}%` }} />
            </div>
            {serverUpload?.status === "completed" && (
              <div className="flex items-center justify-between pt-2">
                <span className="inline-flex items-center gap-1 font-medium text-[var(--accent)]">
                  <CheckCircle2 className="h-4 w-4" /> Processed and parts removed from storage.
                </span>
                <Link to="/incidents" className="font-medium underline">View incidents</Link>
              </div>
            )}
          </div>
        )}

        {errorMessage && <p className="mt-3 text-xs text-[var(--muted-foreground)]">{errorMessage}</p>}
      </div>
    </section>
  );
}
