import { Download, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useToast } from "@/components/Toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { downloadAuditExport, fetchAuditLogs } from "@/lib/v3Api";
import { useWorkspace } from "@/lib/workspaceContext";

export function AuditLogPanel() {
  const { showToast } = useToast();
  const { token, selectedId, handleSignOut } = useWorkspace();
  const [action, setAction] = useState("");
  const [q, setQ] = useState("");
  const [days, setDays] = useState(30);
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setLoading(true);
    setErrorMessage(null);
    fetchAuditLogs(token, { projectId: selectedId || undefined, action: action || undefined, q: q || undefined, days, limit: 50 })
      .then((data) => { if (!cancelled) setEntries(data.entries || []); })
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 401) handleSignOut();
        else setErrorMessage(err?.message || "Could not load audit log.");
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [token, selectedId, action, q, days, handleSignOut]);

  async function handleExport(format) {
    try {
      await downloadAuditExport(token, { projectId: selectedId || undefined, action: action || undefined, q: q || undefined, days, format });
      showToast(`Exported audit log (${format.toUpperCase()})`);
    } catch (err) {
      if (err?.status === 401) handleSignOut();
      else setErrorMessage(err?.message || "Could not export audit log.");
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Audit Log</h2>
          <p className="text-xs text-[var(--muted-foreground)]">Append-only security &amp; operational activity across your projects.</p>
        </div>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => handleExport("csv")}><Download className="h-3.5 w-3.5" /> Export CSV</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => handleExport("json")}><Download className="h-3.5 w-3.5" /> Export JSON</Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--muted-foreground)]" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search summary or actor email..." className="h-8 w-full rounded-md border border-[var(--border)] bg-[var(--background)] pl-8 pr-2.5" />
        </div>
        <select value={action} onChange={(e) => setAction(e.target.value)} className="h-8 rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5">
          <option value="">All actions</option>
          <option value="project">Projects</option>
          <option value="api_key">API Keys</option>
          <option value="incident">Incidents</option>
          <option value="alert_rule">Alerts</option>
          <option value="playbook">Playbook</option>
        </select>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="h-8 rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5">
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>

      {errorMessage && <p className="rounded border border-[var(--border)] bg-[var(--muted)] p-2.5 text-xs">{errorMessage}</p>}

      {loading ? (
        <div className="space-y-2">{[1, 2, 3].map((k) => <div key={k} className="h-12 animate-pulse rounded bg-[var(--muted)]" />)}</div>
      ) : entries.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--border)] p-6 text-center text-xs text-[var(--muted-foreground)]">
          No audit events found for the selected filter.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border)] text-[var(--muted-foreground)]">
              <tr>
                <th className="py-2 pr-3">Timestamp</th>
                <th className="py-2 pr-3">Actor</th>
                <th className="py-2 pr-3">Action</th>
                <th className="py-2">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td className="whitespace-nowrap py-2.5 pr-3 text-[var(--muted-foreground)]">{new Date(entry.createdAt).toLocaleString()}</td>
                  <td className="py-2.5 pr-3 font-medium">{entry.actorEmail}</td>
                  <td className="py-2.5 pr-3"><Badge variant="outline" className="font-mono text-[11px]">{entry.action}</Badge></td>
                  <td className="py-2.5">{entry.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
