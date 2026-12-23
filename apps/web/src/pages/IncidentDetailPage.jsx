import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { IncidentDetailContent } from "@/components/IncidentDetailContent";
import { useToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { createIncidentFix, getIncidentDetail, updateIncidentStatus } from "@/lib/api";
import { useWorkspace } from "@/lib/workspaceContext";

export function IncidentDetailPage() {
  const { id } = useParams();
  const { showToast } = useToast();
  const { token, handleSignOut } = useWorkspace();
  const [detail, setDetail] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  useEffect(() => {
    if (!token || !id) return;
    let cancelled = false;
    setIsLoading(true);
    setErrorMessage(null);
    getIncidentDetail(token, id)
      .then((data) => { if (!cancelled) setDetail(data); })
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 401) handleSignOut();
        else setErrorMessage(err?.message || "Incident not found.");
      })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, [token, id, handleSignOut]);

  async function handleStatusChange(nextStatus) {
    if (!token || !detail?.incident?.id) return;
    setIsUpdating(true);
    try {
      const updated = await updateIncidentStatus(token, detail.incident.id, nextStatus);
      setDetail((prev) => (prev ? { ...prev, incident: updated } : prev));
      showToast(`Status updated to ${nextStatus}`);
    } catch (err) {
      if (err?.status === 401) handleSignOut();
      else setErrorMessage(err?.message || "Could not update status.");
    } finally {
      setIsUpdating(false);
    }
  }

  async function handleAddFix(note) {
    if (!token || !detail?.incident?.id) return;
    const saved = await createIncidentFix(token, detail.incident.id, note);
    setDetail((prev) => (prev ? { ...prev, fixes: [saved, ...(prev.fixes || [])] } : prev));
  }

  if (!token) {
    return (
      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <p className="text-sm">Sign in on Settings to view this incident.</p>
        <Link to="/settings" className="mt-3 inline-block"><Button type="button" variant="outline">Go to Settings</Button></Link>
      </section>
    );
  }
  if (isLoading) {
    return (
      <div className="space-y-3">
        <div className="h-28 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--card)]" />
        <div className="h-52 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--card)]" />
      </div>
    );
  }
  if (errorMessage || !detail) {
    return (
      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <p className="text-sm">{errorMessage || "Incident not found."}</p>
        <Link to="/incidents" className="mt-3 inline-block"><Button type="button" variant="outline"><ArrowLeft className="h-4 w-4" /> Back to Error Inbox</Button></Link>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <Link to="/incidents" className="inline-flex items-center gap-1.5 text-sm text-[var(--muted-foreground)] hover:text-[var(--foreground)]">
        <ArrowLeft className="h-4 w-4" /> Back to Error Inbox
      </Link>
      <IncidentDetailContent
        detail={detail}
        isUpdating={isUpdating}
        onStatusChange={handleStatusChange}
        onAddFix={handleAddFix}
      />
    </section>
  );
}
