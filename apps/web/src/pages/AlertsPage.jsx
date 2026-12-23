import { Bell, FolderPlus, Loader2, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertRuleModal } from "@/components/AlertRuleModal";
import { formatProjectLabel } from "@/components/AppShell";
import { useToast } from "@/components/Toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { createAlertRule, deleteAlertRule, listAlerts, sendAlertRuleTest, updateAlertRule } from "@/lib/v3Api";
import { useWorkspace } from "@/lib/workspaceContext";

export function AlertsPage() {
  const { showToast } = useToast();
  const { token, projects, selectedId, setSelectedId, projectsLoading, handleCreateProject, handleSignOut } = useWorkspace();
  const [rules, setRules] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [testingId, setTestingId] = useState(null);
  const [newProjectName, setNewProjectName] = useState("");

  useEffect(() => {
    if (!token || !selectedId) return;
    let cancelled = false;
    setLoading(true);
    setErrorMessage(null);
    listAlerts(token, selectedId)
      .then((data) => { if (!cancelled) { setRules(data.rules || []); setDeliveries(data.deliveries || []); } })
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 401) handleSignOut();
        else setErrorMessage(err?.message || "Could not load alert rules.");
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [token, selectedId, handleSignOut]);

  const projectOptions = useMemo(() => projects.map((p) => ({ ...p, displayLabel: formatProjectLabel(p, projects) })), [projects]);

  async function handleSaveRule(payload) {
    if (editingRule) {
      const { rule } = await updateAlertRule(token, editingRule.id, payload);
      setRules((prev) => prev.map((r) => (r.id === rule.id ? rule : r)));
      showToast("Alert rule updated");
    } else {
      const { rule } = await createAlertRule(token, payload);
      setRules((prev) => [rule, ...prev]);
      showToast("Alert rule created");
    }
  }

  async function handleToggle(rule) {
    try {
      const { rule: updated } = await updateAlertRule(token, rule.id, { enabled: !rule.enabled });
      setRules((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      showToast(updated.enabled ? "Alert rule enabled" : "Alert rule paused");
    } catch (err) {
      if (err?.status === 401) handleSignOut();
      else setErrorMessage(err?.message || "Could not update alert rule.");
    }
  }

  async function handleDelete(ruleId) {
    try {
      await deleteAlertRule(token, ruleId);
      setRules((prev) => prev.filter((r) => r.id !== ruleId));
      showToast("Alert rule deleted");
    } catch (err) {
      if (err?.status === 401) handleSignOut();
      else setErrorMessage(err?.message || "Could not delete alert rule.");
    }
  }

  async function handleSendTest(ruleId) {
    setTestingId(ruleId);
    try {
      const res = await sendAlertRuleTest(token, ruleId);
      if (res.delivery) setDeliveries((prev) => [res.delivery, ...prev].slice(0, 25));
      showToast(res.ok ? `Test delivered (HTTP ${res.httpStatus})` : `Test failed: ${res.error || res.httpStatus}`, res.ok ? "success" : "info");
    } catch (err) {
      if (err?.status === 401) handleSignOut();
      else showToast(err?.message || "Failed to send test", "info");
    } finally {
      setTestingId(null);
    }
  }

  if (!token) {
    return (
      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <h1 className="text-lg font-semibold">Webhook Alerts</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">Sign in to configure Slack, Discord, or custom webhook notifications.</p>
        <Link to="/settings" className="mt-4 inline-block"><Button type="button" className="bg-[var(--accent)] text-[var(--accent-foreground)]">Sign in on Settings</Button></Link>
      </section>
    );
  }

  if (!projectsLoading && projects.length === 0) {
    return (
      <section className="mx-auto max-w-xl rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <div className="flex items-center gap-2"><FolderPlus className="h-5 w-5 text-[var(--accent)]" /><h1 className="text-lg font-semibold">Create your first project</h1></div>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">Create a project before configuring alert rules.</p>
        <form onSubmit={async (e) => { e.preventDefault(); const c = await handleCreateProject(newProjectName); if (c) { setNewProjectName(""); showToast(`Project "${c.name}" created`); } }} className="mt-4 flex gap-2">
          <input type="text" required value={newProjectName} onChange={(e) => setNewProjectName(e.target.value)} placeholder="e.g. Payments API" className="flex-1 rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm" />
          <Button type="submit" className="bg-[var(--accent)] text-[var(--accent-foreground)]">Create project</Button>
        </form>
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-semibold"><Bell className="h-5 w-5 text-[var(--accent)]" /> Webhook Alerts</h1>
          <p className="text-xs text-[var(--muted-foreground)]">Notify Slack, Discord, or external webhooks with redacted incident alerts.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={selectedId || ""} onChange={(e) => setSelectedId(e.target.value)} className="h-8 rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 text-xs">
            {projectOptions.map((p) => <option key={p.id} value={p.id}>{p.displayLabel}</option>)}
          </select>
          <Button type="button" size="sm" disabled={!selectedId} onClick={() => { setEditingRule(null); setModalOpen(true); }} className="bg-[var(--accent)] text-[var(--accent-foreground)]">
            <Plus className="h-3.5 w-3.5" /> Create Alert Rule
          </Button>
        </div>
      </div>

      {errorMessage && <p className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3 text-xs">{errorMessage}</p>}

      {loading ? (
        <div className="space-y-2">{[1, 2].map((k) => <div key={k} className="h-20 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--card)]" />)}</div>
      ) : rules.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--card)] p-6 text-center text-sm text-[var(--muted-foreground)]">
          No alert rules yet for this project. Click <strong>Create Alert Rule</strong> to add Slack, Discord, or webhook alerts.
        </div>
      ) : (
        <div className="space-y-3">
          {rules.map((rule) => (
            <div key={rule.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">{rule.name}</span>
                  <Badge variant="outline" className="capitalize">{rule.channelType}</Badge>
                  <Badge variant={rule.enabled ? "secondary" : "outline"}>{rule.enabled ? "Enabled" : "Paused"}</Badge>
                </div>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {rule.severityMin} or higher · {rule.thresholdCount}+ events in {rule.windowMinutes}m · {rule.cooldownMinutes}m cooldown · Last triggered: {rule.lastTriggeredAt ? new Date(rule.lastTriggeredAt).toLocaleString() : "Never"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="outline" disabled={testingId === rule.id} onClick={() => handleSendTest(rule.id)}>
                  {testingId === rule.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  Send Test
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => handleToggle(rule)}>{rule.enabled ? "Pause" : "Enable"}</Button>
                <Button type="button" size="sm" variant="outline" onClick={() => { setEditingRule(rule); setModalOpen(true); }}><Pencil className="h-3.5 w-3.5" /></Button>
                <Button type="button" size="sm" variant="outline" onClick={() => handleDelete(rule.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold">Recent Deliveries</h2>
        {deliveries.length === 0 ? (
          <p className="text-xs text-[var(--muted-foreground)]">No webhook deliveries logged yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border)] text-xs">
            {deliveries.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 font-medium ${d.status === "sent" ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-red-500/15 text-red-600 dark:text-red-400"}`}>
                      {d.status === "sent" ? `Sent${d.httpStatus ? ` (${d.httpStatus})` : ""}` : `Failed${d.httpStatus ? ` (${d.httpStatus})` : ""}`}
                    </span>
                    {d.isTest && <Badge variant="outline">Test</Badge>}
                    <span className="truncate font-medium">{d.payloadSummary}</span>
                  </div>
                  {d.errorMessage && <p className="text-[11px] text-[var(--muted-foreground)]">{d.errorMessage}</p>}
                </div>
                <span className="text-[11px] text-[var(--muted-foreground)]">{new Date(d.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <AlertRuleModal isOpen={modalOpen} initialRule={editingRule} projectId={selectedId} onClose={() => setModalOpen(false)} onSave={handleSaveRule} />
    </section>
  );
}
