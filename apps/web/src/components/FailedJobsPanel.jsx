import { Check, Copy, Loader2, RefreshCw, Send, Terminal } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { copyTextToClipboard } from "@/lib/markdown";

function buildQuickStartSnippets(apiUrl, apiKey) {
  const key = apiKey || "cc_live_YOUR_API_KEY";
  return {
    curl: `curl -X POST "${apiUrl}/api/ingest/events" \\
  -H "Content-Type: application/json" \\
  -H "X-Ingest-Key: ${key}" \\
  -d '{"events":[{"eventId":"test-01","severity":"ERROR","message":"Database connection failed","occurredAt":"'$(date -u +%Y-%m-%dT%H:%M:%SZ)'"}]}'`,
    node: `import { createSender } from "@crashcard/sender";

const crashcard = createSender({ key: "${key}", url: "${apiUrl}" });
app.use(crashcard.expressErrorHandler);`,
    python: `import requests, uuid, datetime

requests.post(
    "${apiUrl}/api/ingest/events",
    headers={"X-Ingest-Key": "${key}"},
    json={"events": [{"eventId": str(uuid.uuid4()), "severity": "ERROR", "message": "Worker exception", "occurredAt": datetime.datetime.utcnow().isoformat() + "Z"}]}
)`,
    java: `var client = HttpClient.newHttpClient();
var req = HttpRequest.newBuilder(URI.create("${apiUrl}/api/ingest/events"))
    .header("Content-Type", "application/json")
    .header("X-Ingest-Key", "${key}")
    .POST(HttpRequest.BodyPublishers.ofString("{\\"events\\":[{\\"eventId\\":\\"java-1\\",\\"severity\\":\\"ERROR\\",\\"message\\":\\"NullPointerException\\"}]}"))
    .build();
client.send(req, HttpResponse.BodyHandlers.ofString());`
  };
}

const SNIPPET_TABS = [
  { id: "curl", label: "cURL" },
  { id: "node", label: "Node.js" },
  { id: "python", label: "Python" },
  { id: "java", label: "Java" }
];

export function FailedJobsPanel({
  project,
  createdRawKey,
  failedJobs,
  isLoadingJobs,
  isRetryingId,
  onRetryJob,
  onSendTestError
}) {
  const { showToast } = useToast();
  const [testKey, setTestKey] = useState("");
  const [testBusy, setTestBusy] = useState(false);
  const [testStatus, setTestStatus] = useState(null);
  const [activeLang, setActiveLang] = useState("curl");
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  useEffect(() => {
    if (createdRawKey) setTestKey(createdRawKey);
  }, [createdRawKey]);

  const apiUrl = (
    import.meta.env.VITE_API_BASE_URL ||
    window.location.origin.replace(":3000", ":4000").replace(":5173", ":4000")
  ).replace(/\/+$/, "");

  const snippets = buildQuickStartSnippets(apiUrl, testKey.trim() || createdRawKey);
  const currentCode = snippets[activeLang] || snippets.curl;

  async function handleCopySnippet() {
    if (await copyTextToClipboard(currentCode)) {
      setCopiedSnippet(true);
      showToast("Quick-start snippet copied");
      setTimeout(() => setCopiedSnippet(false), 1800);
    }
  }

  async function handleSendTest(event) {
    event.preventDefault();
    const cleanKey = testKey.trim();
    if (!cleanKey) return;
    setTestBusy(true);
    setTestStatus(null);
    try {
      await onSendTestError(cleanKey);
      setTestStatus("Test error queued! Open Error Inbox in a couple of seconds to view it.");
      showToast("Test error queued");
    } catch (err) {
      setTestStatus(err?.message || "Could not send test error.");
    } finally {
      setTestBusy(false);
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Terminal className="h-4 w-4 text-[var(--accent)]" />
            <h2>Setup steps &amp; test event</h2>
          </div>
          <div className="flex gap-1 rounded-lg border border-[var(--border)] bg-[var(--muted)] p-0.5 text-[11px]">
            {SNIPPET_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveLang(t.id)}
                className={`rounded px-2 py-1 font-medium ${
                  activeLang === t.id ? "bg-[var(--card)] text-[var(--foreground)] shadow-sm" : "text-[var(--muted-foreground)]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative mt-2.5">
          <pre className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 pr-20 font-mono text-xs text-zinc-200">
            {currentCode}
          </pre>
          <button
            type="button"
            onClick={handleCopySnippet}
            className="absolute right-2 top-2 inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200 hover:border-[var(--accent)]"
          >
            {copiedSnippet ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copiedSnippet ? "Copied" : "Copy"}
          </button>
        </div>

        <form onSubmit={handleSendTest} className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="password"
            value={testKey}
            onChange={(e) => setTestKey(e.target.value)}
            placeholder="Paste cc_live_... API key to send a test error"
            className="min-w-52 flex-1 rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs focus:border-[var(--accent)] focus:outline-none"
          />
          <Button type="submit" size="sm" variant="outline" disabled={testBusy || !testKey.trim()}>
            {testBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Send test error
          </Button>
          <Link to="/incidents" className="text-xs font-medium text-[var(--accent)] hover:underline">
            Open Error Inbox
          </Link>
        </form>
        {testStatus && <p className="mt-2 text-xs text-[var(--muted-foreground)]">{testStatus}</p>}
      </div>

      {project.role === "owner" && (
        <div className="border-t border-[var(--border)] pt-4">
          <h3 className="text-sm font-semibold">Failed background jobs</h3>
          {isLoadingJobs ? (
            <div className="mt-2 space-y-2">
              <div className="h-10 animate-pulse rounded bg-[var(--muted)]" />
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
                    <Button type="button" size="sm" variant="outline" disabled={isRetryingId === job.id} onClick={() => onRetryJob(job.id)}>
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
