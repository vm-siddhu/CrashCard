import { AlertCircle, ChevronLeft, ChevronRight, FolderPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { severityBadgeClass } from "@/components/DiagnosisCard";
import { useToast } from "@/components/Toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { listIncidents } from "@/lib/api";
import { useWorkspace } from "@/lib/workspaceContext";

const PAGE_SIZE = 20;

export function IncidentsPage() {
  const { showToast } = useToast();
  const {
    token, projects, selectedId, setSelectedId,
    projectsLoading, handleCreateProject, handleSignOut
  } = useWorkspace();
  const [status, setStatus] = useState("");
  const [severity, setSeverity] = useState("");
  const [page, setPage] = useState(0);
  const [incidents, setIncidents] = useState([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [newProjectName, setNewProjectName] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => { setPage(0); }, [selectedId]);

  useEffect(() => {
    if (!token || !selectedId) return;
    let cancelled = false;
    setIsLoading(true);
    setErrorMessage(null);
    listIncidents(token, selectedId, { status, severity, limit: PAGE_SIZE, offset: page * PAGE_SIZE })
      .then((data) => {
        if (cancelled) return;
        setIncidents(data.incidents);
        setTotal(data.total);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 401) handleSignOut();
        else setErrorMessage(err?.message || "Could not load incidents.");
      })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, [token, selectedId, status, severity, page, handleSignOut]);

  async function onCreateFirstProject(event) {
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

  if (!token) {
    return (
      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <h1 className="text-lg font-semibold">Incidents</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Sign in to receive live production crashes, group duplicates, and track release evidence.
        </p>
        <Link to="/settings" className="mt-4 inline-block">
          <Button type="button" className="bg-[var(--accent)] text-[var(--accent-foreground)]">Sign in on Settings</Button>
        </Link>
      </section>
    );
  }

  if (projectsLoading) {
    return (
      <section className="space-y-3">
        <div className="h-16 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--card)]" />
        <div className="h-24 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--card)]" />
        <div className="h-24 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--card)]" />
      </section>
    );
  }

  if (projects.length === 0) {
    return (
      <section className="mx-auto max-w-xl rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <FolderPlus className="h-5 w-5 text-[var(--accent)]" />
          <h1 className="text-lg font-semibold">Create your first project</h1>
        </div>
        <p className="mt-1.5 text-sm text-[var(--muted-foreground)]">
          Projects group your app&apos;s live crash events, deploy releases, and large log uploads.
        </p>
        <form onSubmit={onCreateFirstProject} className="mt-4 flex flex-wrap gap-2">
          <input
            type="text"
            required
            maxLength={80}
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            placeholder="e.g. Web API Production"
            className="min-w-[200px] flex-1 rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
          />
          <Button type="submit" disabled={creating} className="bg-[var(--accent)] text-[var(--accent-foreground)]">
            {creating ? "Creating..." : "Create project"}
          </Button>
        </form>
      </section>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
        <h1 className="text-lg font-semibold">Project incidents</h1>
        <div className="flex flex-wrap gap-2 text-xs">
          <select value={selectedId || ""} onChange={(e) => { setSelectedId(e.target.value); setPage(0); }} className="rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5">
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

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((k) => (
            <div key={k} className="h-20 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--card)]" />
          ))}
        </div>
      ) : incidents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--card)] p-6 text-sm text-[var(--muted-foreground)]">
          <AlertCircle className="mb-2 h-5 w-5 text-[var(--accent)]" />
          <p className="font-medium text-[var(--foreground)]">No matching incidents yet</p>
          <p className="mt-1 text-xs">
            Send a test error from <Link to="/settings" className="text-[var(--accent)] underline">Settings</Link> or stream a large log in the <Link to="/triage" className="text-[var(--accent)] underline">Triage Workbench</Link>.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-sm">
          {incidents.map((item) => (
            <Link key={item.id} to={`/incidents/${item.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-[var(--muted)]">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className={severityBadgeClass(item.severity)}>{item.severity}</Badge>
                  <Badge variant="outline">{item.status}</Badge>
                  <span className="truncate text-sm font-medium">{item.title}</span>
                </div>
                <p className="text-xs text-[var(--muted-foreground)]">
                  First seen {new Date(item.firstSeen).toLocaleString()} · Last seen {new Date(item.lastSeen).toLocaleString()}
                </p>
              </div>
              <span className="rounded-md border border-[var(--border)] bg-[var(--muted)] px-2.5 py-1 font-mono text-xs font-semibold">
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
