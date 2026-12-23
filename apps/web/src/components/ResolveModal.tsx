import { scrub, type FixMemory, type TriggerFingerprint } from "@crashcard/core";
import { BookmarkCheck, Loader2, ShieldCheck, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { createFixMemory } from "@/lib/api";

export interface ResolveModalProps {
  isOpen: boolean;
  fingerprint: TriggerFingerprint;
  errorTitle: string;
  toolHint?: string;
  onClose: () => void;
  onSaved: (memory: FixMemory) => void;
}

const MAX_NOTE_LENGTH = 200;

export function ResolveModal({
  isOpen,
  fingerprint,
  errorTitle,
  toolHint,
  onClose,
  onSaved
}: ResolveModalProps) {
  const [note, setNote] = useState("");
  const [projectLabel, setProjectLabel] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const cleanedNote = scrub(note.replace(/[\r\n\t]+/g, " ").trim()).text.slice(0, MAX_NOTE_LENGTH);
  const cleanedProject = scrub(projectLabel.replace(/[\r\n\t]+/g, " ").trim()).text.slice(0, 80);

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!cleanedNote) return;

    setIsSaving(true);
    setErrorMessage(null);
    try {
      const saved = await createFixMemory({
        exactKey: fingerprint.exactKey,
        classKey: fingerprint.classKey,
        errorTitle,
        note: cleanedNote,
        projectLabel: cleanedProject || undefined,
        toolHint
      });
      setNote("");
      setProjectLabel("");
      onSaved(saved);
      onClose();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Could not save fix memory.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resolve-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 text-[var(--card-foreground)] shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookmarkCheck className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
            <h2 id="resolve-modal-title" className="text-lg font-semibold">
              Mark Crash Resolved
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close resolve dialog"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1.5 text-xs text-[var(--muted-foreground)]">
          Save a short 1-line fix note so CrashCard can remind you the next time this device hits{" "}
          <strong className="text-[var(--foreground)]">{errorTitle}</strong>.
        </p>

        {fingerprint.isLowSpecificity && (
          <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
            This error looks generic (such as HTTP 500 or <code>Error: undefined</code>), so
            CrashCard will store it in your Fix Memory list but won&rsquo;t auto-match it against
            unrelated crashes.
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
          <div>
            <div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
              <label htmlFor="fix-note-input">1-line fix note (scrubbed before save)</label>
              <span className="text-[var(--muted-foreground)]">
                {note.length} / {MAX_NOTE_LENGTH}
              </span>
            </div>
            <input
              id="fix-note-input"
              type="text"
              maxLength={MAX_NOTE_LENGTH}
              required
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Started local Postgres service and fixed port 5432 in .env"
              className="h-9 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
            />
          </div>

          <div>
            <label
              htmlFor="project-label-input"
              className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Project label (optional)
            </label>
            <input
              id="project-label-input"
              type="text"
              maxLength={80}
              value={projectLabel}
              onChange={(e) => setProjectLabel(e.target.value)}
              placeholder="e.g. crashcard-api"
              className="h-9 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
            />
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-emerald-800 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>Notes are scrubbed locally and on the server. Raw logs are never stored.</span>
          </div>

          {errorMessage && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200">
              {errorMessage}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={!cleanedNote || isSaving}>
              {isSaving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save to Fix Playbook"
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
