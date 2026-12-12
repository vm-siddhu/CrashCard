import { Check, Copy, KeyRound, Loader2, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { copyTextToClipboard } from "@/lib/markdown";

export function ProjectKeysPanel({
  project,
  keys,
  isLoading,
  isMutating,
  createdRawKey,
  errorMessage,
  onCreateKey,
  onRevokeKey,
  onDismissRawKey
}) {
  const [label, setLabel] = useState("production");
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  async function handleCopyRawKey() {
    if (!createdRawKey) return;
    const ok = await copyTextToClipboard(createdRawKey);
    if (!ok) return;
    setCopied(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 2000);
  }

  function handleCreate(event) {
    event.preventDefault();
    const clean = label.trim() || "default";
    onCreateKey(clean);
  }

  const isOwner = project.role === "owner";

  return (
    <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">{project.name} — Ingest keys</h2>
          <p className="text-xs text-[var(--muted-foreground)]">
            Keys are hashed before saving. Copy a new key right away — it is shown once.
          </p>
        </div>
        <span className="rounded-full border border-[var(--border)] px-2.5 py-0.5 text-xs">
          Role: {project.role}
        </span>
      </div>

      {createdRawKey && (
        <div className="space-y-2 rounded-lg border border-[var(--accent)] bg-[var(--muted)] p-3.5 text-xs">
          <p className="font-semibold">New ingest key created (copy now — shown only once):</p>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border)] bg-[var(--card)] px-3 py-2">
            <span className="break-all select-all font-medium">{createdRawKey}</span>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={handleCopyRawKey}>
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied!" : "Copy"}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={onDismissRawKey}>
                Done
              </Button>
            </div>
          </div>
        </div>
      )}

      {isOwner && (
        <form onSubmit={handleCreate} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={label}
            maxLength={60}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Key label (e.g. production)"
            className="min-w-44 flex-1 rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-sm focus:border-[var(--accent)] focus:outline-none"
          />
          <Button
            type="submit"
            disabled={isMutating}
            size="sm"
            className="bg-[var(--accent)] text-[var(--accent-foreground)] hover:opacity-90"
          >
            {isMutating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Create ingest key
          </Button>
        </form>
      )}

      {errorMessage && (
        <p className="rounded-md border border-[var(--border)] bg-[var(--muted)] p-2.5 text-xs">
          {errorMessage}
        </p>
      )}

      {isLoading ? (
        <div className="flex items-center gap-2 py-4 text-xs text-[var(--muted-foreground)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" /> Loading keys...
        </div>
      ) : keys.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--border)] p-4 text-xs text-[var(--muted-foreground)]">
          No ingest keys yet. Create one to wire up the CrashCard sender in Phase 4.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
          {keys.map((key) => (
            <li key={key.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <KeyRound className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span className="font-medium">{key.label}</span>
                <span className="text-[var(--muted-foreground)]">{key.keyPrefix}…</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[var(--muted-foreground)]">
                  {key.revokedAt ? "Revoked" : `Created ${new Date(key.createdAt).toLocaleDateString()}`}
                </span>
                {isOwner && !key.revokedAt && (
                  <Button type="button" size="sm" variant="outline" disabled={isMutating} onClick={() => onRevokeKey(key.id)}>
                    <Trash2 className="h-3.5 w-3.5" /> Revoke
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
