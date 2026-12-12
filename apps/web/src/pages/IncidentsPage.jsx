import { AlertCircle, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { severityBadgeClass } from "@/components/DiagnosisCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { listIncidents, listProjects } from "@/lib/api";
import { clearAuthSession, loadAuthSession } from "@/lib/authStorage";

const PAGE_SIZE = 20;

export function IncidentsPage() {
  const [session, setSession] = useState(() => loadAuthSession());
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState("");
  const [status, setStatus] = useState("");
  const [severity, setSeverity] = useState("");
  const [page, setPage] = useState(0);
  const [incidents, setIncidents] = useState([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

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

  useEffect(() => {
    if (!session?.accessToken || !projectId) return;
    let cancelled = false;
    setIsLoading(true);
    setErrorMessage(null);
    listIncidents(session.accessToken, projectId, { status, severity, limit: PAGE_SIZE, offset: page * PAGE_SIZE })
      .then((data) => {
        if (cancelled) return;
        setIncidents(data.incidents);
        setTotal(data.total);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 401) { clearAuthSession(); setSession(null); }
        else setErrorMessage(err?.message || "Could not load incidents.");
      })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, [session?.accessToken, projectId, status, severity, page]);

  if (!session?.accessToken) {
    return (
      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <h1 className="text-lg font-semibold">Incidents</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">Sign in on Settings to view incidents for your projects.</p>
        <Link to="/settings" className="mt-4 inline-block"><Button type="button" variant="outline">Go to Settings</Button></Link>
      </section>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
        <h1 className="text-lg font-semibold">Project incidents</h1>
        <div className="flex flex-wrap gap-2 text-xs">
          <select value={projectId} onChange={(e) => { setProjectId(e.target.value); setPage(0); }} className="rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5">
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }} className="rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5">
            <option value="">All statuses</option>
            <option value="open">Open</option>
            <option value="resolved">Resolved</option>
            <option value="ignored">Ignored</option>
          </select>
          <select value={severity} onChange={(e) => { setSeverity(e.target.value); setPage(0); }} className="rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5">
            <option value="">All severities</option>
            <option value="FATAL">FATAL</option>
            <option value="ERROR">ERROR</option>
            <option value="WARN">WARN</option>
          </select>
        </div>
      </div>

      {errorMessage && <p className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3 text-xs">{errorMessage}</p>}

      {!projectId ? (
        <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-sm text-[var(--muted-foreground)]">
          Create a project in <Link to="/settings" className="text-[var(--accent)] underline">Settings</Link> first.
        </div>
      ) : isLoading ? (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 text-sm"><Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" /> Loading incidents...</div>
      ) : incidents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-sm text-[var(--muted-foreground)]">
          <AlertCircle className="mb-2 h-5 w-5 text-[var(--accent)]" /> No matching incidents yet.
        </div>
      ) : (
        <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-sm">
          {incidents.map((item) => (
            <Link key={item.id} to={`/incidents/${item.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-[var(--muted)]">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className={severityBadgeClass(item.severity)}>{item.severity}</Badge>
                  <Badge variant="outline">{item.status}</Badge>
                  <span className="text-sm font-medium">{item.title}</span>
                </div>
                <p className="text-xs text-[var(--muted-foreground)]">
                  First seen {new Date(item.firstSeen).toLocaleString()} · Last seen {new Date(item.lastSeen).toLocaleString()}
                </p>
              </div>
              <span className="rounded-md border border-[var(--border)] bg-[var(--muted)] px-2.5 py-1 text-xs font-semibold">
                {item.count.toLocaleString()}x
              </span>
            </Link>
          ))}
        </div>
      )}

      {total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-xs text-[var(--muted-foreground)]">
          <span>Page {page + 1} of {totalPages} ({total} total)</span>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-4 w-4" /> Prev</Button>
            <Button type="button" size="sm" variant="outline" disabled={page + 1 >= totalPages} onClick={() => setPage((p) => p + 1)}>Next <ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
      )}
    </section>
  );
}
