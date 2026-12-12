import { Loader2, RefreshCw, Send, Terminal } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export function FailedJobsPanel({
  project,
  createdRawKey,
  failedJobs,
  isLoadingJobs,
  isRetryingId,
  onRetryJob,
  onSendTestError
}) {
  const [testKey, setTestKey] = useState("");
  const [testBusy, setTestBusy] = useState(false);
  const [testStatus, setTestStatus] = useState(null);

  useEffect(() => {
    if (createdRawKey) setTestKey(createdRawKey);
  }, [createdRawKey]);

  async function handleSendTest(event) {
    event.preventDefault();
    const cleanKey = testKey.trim();
    if (!cleanKey) return;
    setTestBusy(true);
    setTestStatus(null);
    try {
      await onSendTestError(cleanKey);
      setTestStatus("Test error queued. Open Incidents in a couple of seconds to see it.");
    } catch (err) {
      setTestStatus(err?.message || "Could not send test error.");
    } finally {
      setTestBusy(false);
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
      <div>
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Terminal className="h-4 w-4 text-[var(--accent)]" />
          <h2>Setup steps &amp; test event</h2>
        </div>
        <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-slate-200">
          {`import { createSender } from "@crashcard/sender";\nconst crashcard = createSender({ key: process.env.CRASHCARD_KEY, url: "${window.location.origin.replace(":3000", ":4000").replace(":5173", ":4000")}" });\napp.use(crashcard.expressErrorHandler);`}
        </pre>

        <form onSubmit={handleSendTest} className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="password"
            value={testKey}
            onChange={(e) => setTestKey(e.target.value)}
            placeholder="Paste cc_live_... ingest key to send a test error"
            className="min-w-52 flex-1 rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs focus:border-[var(--accent)] focus:outline-none"
          />
          <Button type="submit" size="sm" variant="outline" disabled={testBusy || !testKey.trim()}>
            {testBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Send test error
          </Button>
          <Link to="/incidents" className="text-xs font-medium text-[var(--accent)] hover:underline">
            View incidents
          </Link>
        </form>
        {testStatus && <p className="mt-2 text-xs text-[var(--muted-foreground)]">{testStatus}</p>}
      </div>

      {project.role === "owner" && (
        <div className="border-t border-[var(--border)] pt-4">
          <h3 className="text-sm font-semibold">Failed background jobs</h3>
          {isLoadingJobs ? (
            <div className="mt-2 flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" /> Loading failed jobs...
            </div>
          ) : failedJobs.length === 0 ? (
            <p className="mt-2 text-xs text-[var(--muted-foreground)]">No failed ingest jobs.</p>
          ) : (
            <ul className="mt-2 divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
              {failedJobs.map((job) => (
                <li key={job.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                  <div>
                    <div className="font-medium">{job.errorMessage}</div>
                    <div className="text-[var(--muted-foreground)]">
                      {new Date(job.createdAt).toLocaleString()} · Status: {job.status}
                    </div>
                  </div>
                  {job.status === "failed" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isRetryingId === job.id}
                      onClick={() => onRetryJob(job.id)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retry
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
