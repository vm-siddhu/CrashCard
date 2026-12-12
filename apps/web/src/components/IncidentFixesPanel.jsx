import { Loader2, MessageSquarePlus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function IncidentFixesPanel({ fixes, onAddFix }) {
  const [note, setNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    const clean = note.trim();
    if (!clean) return;
    setIsSaving(true);
    setErrorMessage(null);
    try {
      await onAddFix(clean);
      setNote("");
    } catch (err) {
      setErrorMessage(err?.message || "Could not save team fix.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
      <div>
        <h2 className="text-sm font-semibold">Team fixes</h2>
        <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
          Record what resolved this incident so teammates see it next time. Secrets are masked automatically.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-wrap gap-2">
        <input
          type="text"
          required
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What fixed this? (e.g. Increased Postgres pool limit in config/db.js)"
          className="min-w-52 flex-1 rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-sm focus:border-[var(--accent)] focus:outline-none"
        />
        <Button
          type="submit"
          size="sm"
          disabled={isSaving || !note.trim()}
          className="bg-[var(--accent)] text-[var(--accent-foreground)] hover:opacity-90"
        >
          {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageSquarePlus className="h-3.5 w-3.5" />}
          Save fix
        </Button>
      </form>

      {errorMessage && (
        <p className="rounded-md border border-[var(--border)] bg-[var(--muted)] p-2.5 text-xs">
          {errorMessage}
        </p>
      )}

      {!fixes || fixes.length === 0 ? (
        <p className="text-xs text-[var(--muted-foreground)]">No team fixes recorded yet.</p>
      ) : (
        <ul className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
          {fixes.map((fix) => (
            <li key={fix.id} className="space-y-1 p-3 text-xs">
              <p className="text-sm">{fix.note}</p>
              <p className="text-[var(--muted-foreground)]">
                {fix.authorEmail} · {new Date(fix.createdAt).toLocaleString()}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
