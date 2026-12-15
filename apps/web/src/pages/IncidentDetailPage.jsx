import { matchKnownError } from "@crashcard/core";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { severityBadgeClass } from "@/components/DiagnosisCard";
import { IncidentEventsList } from "@/components/IncidentEventsList";
import { IncidentEvidenceCard } from "@/components/IncidentEvidenceCard";
import { IncidentFixesPanel } from "@/components/IncidentFixesPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { createIncidentFix, getIncidentDetail, updateIncidentStatus } from "@/lib/api";
import { clearAuthSession, loadAuthSession } from "@/lib/authStorage";

export function IncidentDetailPage() {
  const { id } = useParams();
  const [session, setSession] = useState(() => loadAuthSession());
  const [detail, setDetail] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  useEffect(() => {
    if (!session?.accessToken || !id) return;
    let cancelled = false;
    setIsLoading(true);
    setErrorMessage(null);
    getIncidentDetail(session.accessToken, id)
      .then((data) => { if (!cancelled) setDetail(data); })
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 401) { clearAuthSession(); setSession(null); }
        else setErrorMessage(err?.message || "Incident not found.");
      })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, [session?.accessToken, id]);

  async function handleStatusChange(nextStatus) {
    if (!session?.accessToken || !detail?.incident?.id) return;
    setIsUpdating(true);
    try {
      const updated = await updateIncidentStatus(session.accessToken, detail.incident.id, nextStatus);
      setDetail((prev) => (prev ? { ...prev, incident: updated } : prev));
    } catch (err) {
      if (err?.status === 401) { clearAuthSession(); setSession(null); }
      else setErrorMessage(err?.message || "Could not update status.");
    } finally {
      setIsUpdating(false);
    }
  }

  async function handleAddFix(note) {
    if (!session?.accessToken || !detail?.incident?.id) return;
    try {
      const saved = await createIncidentFix(session.accessToken, detail.incident.id, note);
      setDetail((prev) => (prev ? { ...prev, fixes: [saved, ...(prev.fixes || [])] } : prev));
    } catch (err) {
      if (err?.status === 401) { clearAuthSession(); setSession(null); }
      throw err;
    }
  }

  if (!session?.accessToken) {
    return (
      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <p className="text-sm">Sign in on Settings to view this incident.</p>
        <Link to="/settings" className="mt-3 inline-block"><Button type="button" variant="outline">Go to Settings</Button></Link>
      </section>
    );
  }
  if (isLoading) {
    return <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 text-sm"><Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" /> Loading incident...</div>;
  }
  if (errorMessage || !detail) {
    return (
      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <p className="text-sm">{errorMessage || "Incident not found."}</p>
        <Link to="/incidents" className="mt-3 inline-block"><Button type="button" variant="outline"><ArrowLeft className="h-4 w-4" /> Back to incidents</Button></Link>
      </section>
    );
  }

  const { incident, events, release, evidence, relatedEvents, fixes } = detail;
  const known = matchKnownError(incident.title);
  const cause = incident.cause;
  const fixesToTry = cause?.fixes?.length ? cause.fixes : known?.suggestedFixes || [{ step: "Inspect recent sample events below." }];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/incidents" className="inline-flex items-center gap-1.5 text-sm text-[var(--muted-foreground)] hover:text-[var(--foreground)]">
          <ArrowLeft className="h-4 w-4" /> Back to incidents
        </Link>
        <select disabled={isUpdating} value={incident.status} onChange={(e) => handleStatusChange(e.target.value)} className="rounded-md border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-medium">
          <option value="open">open</option>
          <option value="resolved">resolved</option>
          <option value="ignored">ignored</option>
        </select>
      </div>

      <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={severityBadgeClass(incident.severity)}>{incident.severity}</Badge>
          <Badge variant="outline">{incident.count.toLocaleString()}x occurrences</Badge>
          <Badge variant="outline">Last seen {new Date(incident.lastSeen).toLocaleString()}</Badge>
        </div>
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">What broke</h2>
          <h1 className="mt-1 text-xl font-semibold">{cause?.headline || known?.title || incident.title}</h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">{cause?.explanation || known?.summary || incident.title}</p>
        </div>
        <div className="border-t border-[var(--border)] pt-3">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">Why we think so</h2>
          <p className="mt-1 text-sm">{cause?.whyThisIsTheTrigger || `Grouped by fingerprint from first seen at ${new Date(incident.firstSeen).toLocaleString()}.`}</p>
        </div>
        <div className="border-t border-[var(--border)] pt-3">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">What to try</h2>
          <ul className="mt-2 space-y-1.5 text-sm">
            {fixesToTry.map((f, idx) => <li key={idx} className="rounded border border-[var(--border)] bg-[var(--muted)] px-3 py-2">{f.step}</li>)}
          </ul>
        </div>
      </div>

      <IncidentEvidenceCard release={release} evidence={evidence} />
      <IncidentEventsList events={events} relatedEvents={relatedEvents} />
      <IncidentFixesPanel fixes={fixes} onAddFix={handleAddFix} />
    </section>
  );
}
