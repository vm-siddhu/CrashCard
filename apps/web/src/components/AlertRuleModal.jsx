import { Bell, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const URL_HINTS = {
  slack: "https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXXXXXX",
  discord: "https://discord.com/api/webhooks/1234567890/abcdefghijklmnopqrstuvwxyz",
  webhook: "https://api.yourapp.com/webhooks/crashcard"
};

export function AlertRuleModal({ isOpen, initialRule, projectId, onClose, onSave }) {
  const [name, setName] = useState("");
  const [channelType, setChannelType] = useState("slack");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [severityMin, setSeverityMin] = useState("ERROR");
  const [thresholdCount, setThresholdCount] = useState(1);
  const [windowMinutes, setWindowMinutes] = useState(5);
  const [cooldownMinutes, setCooldownMinutes] = useState(15);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    if (initialRule) {
      setName(initialRule.name);
      setChannelType(initialRule.channelType);
      setWebhookUrl(initialRule.webhookUrl);
      setSeverityMin(initialRule.severityMin);
      setThresholdCount(initialRule.thresholdCount);
      setWindowMinutes(initialRule.windowMinutes);
      setCooldownMinutes(initialRule.cooldownMinutes);
    } else {
      setName("");
      setChannelType("slack");
      setWebhookUrl("");
      setSeverityMin("ERROR");
      setThresholdCount(1);
      setWindowMinutes(5);
      setCooldownMinutes(15);
    }
  }, [isOpen, initialRule]);

  if (!isOpen) return null;

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setErrorMessage(null);
    try {
      await onSave({
        projectId,
        name: name.trim(),
        channelType,
        webhookUrl: webhookUrl.trim(),
        severityMin,
        thresholdCount: Number(thresholdCount),
        windowMinutes: Number(windowMinutes),
        cooldownMinutes: Number(cooldownMinutes)
      });
      onClose();
    } catch (err) {
      setErrorMessage(err?.message || "Could not save alert rule.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-xl">
        <div className="flex items-center justify-between pb-3">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-base font-semibold">{initialRule ? "Edit Alert Rule" : "Create Alert Rule"}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close alert rule dialog"><X className="h-4 w-4" /></button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <label className="block font-medium">
            Rule Name
            <input type="text" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Production Critical Errors" className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 text-sm" />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block font-medium">
              Channel Type
              <select value={channelType} onChange={(e) => setChannelType(e.target.value)} className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 text-sm">
                <option value="slack">Slack</option>
                <option value="discord">Discord</option>
                <option value="webhook">Generic Webhook</option>
              </select>
            </label>
            <label className="block font-medium">
              Minimum Severity
              <select value={severityMin} onChange={(e) => setSeverityMin(e.target.value)} className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 text-sm">
                <option value="WARN">WARN</option>
                <option value="ERROR">ERROR</option>
                <option value="FATAL">FATAL</option>
              </select>
            </label>
          </div>

          <label className="block font-medium">
            Webhook URL
            <input type="url" required value={webhookUrl} onChange={(e) => setWebhookUrl(e.target.value)} placeholder={URL_HINTS[channelType]} className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 font-mono text-xs" />
          </label>

          <div className="grid grid-cols-3 gap-2">
            <label className="block font-medium">
              Event Threshold
              <input type="number" min={1} max={10000} value={thresholdCount} onChange={(e) => setThresholdCount(e.target.value)} className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 text-sm" />
            </label>
            <label className="block font-medium">
              Window (min)
              <input type="number" min={1} max={1440} value={windowMinutes} onChange={(e) => setWindowMinutes(e.target.value)} className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 text-sm" />
            </label>
            <label className="block font-medium">
              Cooldown (min)
              <input type="number" min={1} max={1440} value={cooldownMinutes} onChange={(e) => setCooldownMinutes(e.target.value)} className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 text-sm" />
            </label>
          </div>

          {errorMessage && <p className="rounded border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-500">{errorMessage}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" size="sm" disabled={saving} className="bg-[var(--accent)] text-[var(--accent-foreground)]">
              {saving ? "Saving..." : initialRule ? "Update Rule" : "Create Rule"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
