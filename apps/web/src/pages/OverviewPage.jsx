import { Activity, AlertTriangle, CheckCircle2, ExternalLink, Flame, Layers, Send, Terminal, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { formatProjectLabel } from "@/components/AppShell";
import { severityBadgeClass } from "@/components/DiagnosisCard";
import { IncidentDetailContent } from "@/components/IncidentDetailContent";
import { OverviewCharts } from "@/components/OverviewCharts";
import { useToast } from "@/components/Toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { createIncidentFix, getIncidentDetail, updateIncidentStatus } from "@/lib/api";
import { fetchOverview } from "@/lib/v3Api";
import { useWorkspace } from "@/lib/workspaceContext";

const RANGES = [
  { id: "24h", label: "24h" },
  { id: "7d", label: "7d" },
  { id: "30d", label: "30d" }
];

export function OverviewPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { token, projects, selectedId, handleSignOut } = useWorkspace();
  const [scopeProjectId, setScopeProjectId] = useState(selectedId || "");
  const [range, setRange] = useState("7d");
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const [drawerId, setDrawerId] = useState(null);
  const [drawerDetail, setDrawerDetail] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerUpdating, setDrawerUpdating] = useState(false);

  useEffect(() => {
    setScopeProjectId(selectedId || "");
  }, [selectedId]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setLoading(true);
    setErrorMessage(null);
    fetchOverview(token, { projectId: scopeProjectId || undefined, range })
      .then((data) => { if (!cancelled) setOverview(data); })
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 401) handleSignOut();
        else setErrorMessage(err?.message || "Could not load overview metrics.");
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [token, scopeProjectId, range, handleSignOut]);

  useEffect(() => {
    if (!token || !drawerId) { setDrawerDetail(null); return; }
    let cancelled = false;
    setDrawerLoading(true);
    getIncidentDetail(token, drawerId)
      .then((d) => { if (!cancelled) setDrawerDetail(d); })
      .catch((err) => { if (!cancelled && err?.status === 401) handleSignOut(); })
      .finally(() => { if (!cancelled) setDrawerLoading(false); });
    return () => { cancelled = true; };
  }, [token, drawerId, handleSignOut]);

  const projectOptions = useMemo(
    () => projects.map((p) => ({ ...p, displayLabel: formatProjectLabel(p, projects) })),
    [projects]
  );

  async function handleDrawerStatus(nextStatus) {
    if (!token || !drawerDetail?.incident?.id) return;
    setDrawerUpdating(true);
    try {
      const updated = await updateIncidentStatus(token, drawerDetail.incident.id, nextStatus);
      setDrawerDetail((prev) => (prev ? { ...prev, incident: updated } : prev));
      showToast(`Status updated to ${nextStatus}`);
    } catch (err) {
      if (err?.status === 401) handleSignOut();
    } finally {
      setDrawerUpdating(false);
    }
  }

  async function handleDrawerAddFix(note) {
    if (!token || !drawerDetail?.incident?.id) return;
    const saved = await createIncidentFix(token, drawerDetail.incident.id, note);
    setDrawerDetail((prev) => (prev ? { ...prev, fixes: [saved, ...(prev.fixes || [])] } : prev));
  }

  if (!token) {
    return (
      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <h1 className="text-lg font-semibold">Overview</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Sign in to monitor error volume, resolution trends, and recent critical incidents across your projects.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/settings"><Button type="button" className="bg-[var(--accent)] text-[var(--accent-foreground)]">Sign in on Settings</Button></Link>
          <Link to="/triage"><Button type="button" variant="outline">Open Log Analyzer</Button></Link>
        </div>
      </section>
    );
  }

  const kpis = overview?.kpis || { totalEvents: 0, openIncidents: 0, criticalIncidents: 0, resolvedIncidents: 0, resolutionRatePct: 0 };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
        <h1 className="text-lg font-semibold">Overview</h1>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select value={scopeProjectId} onChange={(e) => setScopeProjectId(e.target.value)} className="h-8 rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5">
            <option value="">All Projects</option>
            {projectOptions.map((p) => <option key={p.id} value={p.id}>{p.displayLabel}</option>)}
          </select>
          <div className="flex rounded-lg border border-[var(--border)] bg-[var(--muted)] p-0.5">
            {RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRange(r.id)}
                className={`rounded-md px-2.5 py-1 font-medium ${range === r.id ? "bg-[var(--card)] text-[var(--foreground)] shadow-sm" : "text-[var(--muted-foreground)]"}`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {errorMessage && <p className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3 text-xs">{errorMessage}</p>}

      {loading && !overview ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((k) => <div key={k} className="h-24 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--card)]" />)}
        </div>
      ) : kpis.totalEvents === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--card)] p-8 text-center shadow-sm">
          <Layers className="mx-auto mb-2 h-6 w-6 text-[var(--accent)]" />
          <h2 className="text-base font-semibold">No ingested events in this time window</h2>
          <p className="mt-1 text-xs text-[var(--muted-foreground)]">Analyze a log locally right now or send a test event from Settings to populate dashboard metrics.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link to="/triage"><Button type="button" size="sm" className="bg-[var(--accent)] text-[var(--accent-foreground)]"><Terminal className="h-3.5 w-3.5" /> Analyze a Log</Button></Link>
            <Link to="/settings"><Button type="button" size="sm" variant="outline"><Send className="h-3.5 w-3.5" /> Send Test Error</Button></Link>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs text-[var(--muted-foreground)]"><span>Total Events</span><Activity className="h-4 w-4 text-[var(--accent)]" /></div>
              <div className="mt-2 font-mono text-2xl font-semibold">{kpis.totalEvents.toLocaleString()}</div>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs text-[var(--muted-foreground)]"><span>Open Incidents</span><AlertTriangle className="h-4 w-4 text-amber-500" /></div>
              <div className="mt-2 font-mono text-2xl font-semibold">{kpis.openIncidents.toLocaleString()}</div>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs text-[var(--muted-foreground)]"><span>Critical / Fatal</span><Flame className="h-4 w-4 text-red-500" /></div>
              <div className="mt-2 font-mono text-2xl font-semibold">{kpis.criticalIncidents.toLocaleString()}</div>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs text-[var(--muted-foreground)]"><span>Resolution Rate</span><CheckCircle2 className="h-4 w-4 text-emerald-500" /></div>
              <div className="mt-2 font-mono text-2xl font-semibold">{kpis.resolutionRatePct}%</div>
            </div>
          </div>

          <OverviewCharts timeline={overview?.timeline || []} severityBreakdown={overview?.severityBreakdown} />

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
              <h2 className="mb-3 text-sm font-semibold">Top Recurring Patterns</h2>
              {(overview?.topPatterns || []).length === 0 ? (
                <p className="text-xs text-[var(--muted-foreground)]">No recurring patterns recorded.</p>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {overview.topPatterns.map((p) => (
                    <button key={p.incidentId} type="button" onClick={() => navigate(`/incidents?incident=${p.incidentId}`)} className="flex w-full items-center justify-between gap-3 py-2.5 text-left text-xs hover:bg-[var(--muted)]/50">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2"><Badge className={severityBadgeClass(p.severity)}>{p.severity}</Badge><span className="truncate font-medium">{p.title}</span></div>
                      </div>
                      <span className="rounded border border-[var(--border)] bg-[var(--muted)] px-2 py-0.5 font-mono font-semibold">{p.count.toLocaleString()}x</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
              <h2 className="mb-3 text-sm font-semibold">Recent Critical Incidents</h2>
              {(overview?.recentCritical || []).length === 0 ? (
                <p className="text-xs text-[var(--muted-foreground)]">No open critical or fatal incidents.</p>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {overview.recentCritical.map((inc) => (
                    <button key={inc.id} type="button" onClick={() => setDrawerId(inc.id)} className="flex w-full items-center justify-between gap-3 py-2.5 text-left text-xs hover:bg-[var(--muted)]/50">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2"><Badge className={severityBadgeClass(inc.severity)}>{inc.severity}</Badge><span className="truncate font-medium">{inc.title}</span></div>
                        <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">{new Date(inc.lastSeen).toLocaleString()}</p>
                      </div>
                      <span className="rounded border border-[var(--border)] bg-[var(--muted)] px-2 py-0.5 font-mono font-semibold">{inc.count.toLocaleString()}x</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {drawerId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
          <div className="flex h-full w-full max-w-3xl flex-col overflow-y-auto border-l border-[var(--border)] bg-[var(--background)] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[var(--border)] pb-3">
              <Link to={`/incidents/${drawerId}`} className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:underline"><ExternalLink className="h-3.5 w-3.5" /> Open full page view</Link>
              <button type="button" onClick={() => setDrawerId(null)} aria-label="Close incident drawer" className="rounded p-1 hover:bg-[var(--muted)]"><X className="h-4 w-4" /></button>
            </div>
            {drawerLoading || !drawerDetail ? (
              <div className="h-40 animate-pulse rounded-xl bg-[var(--card)]" />
            ) : (
              <IncidentDetailContent detail={drawerDetail} isUpdating={drawerUpdating} onStatusChange={handleDrawerStatus} onAddFix={handleDrawerAddFix} />
            )}
          </div>
        </div>
      )}
    </section>
  );
}
