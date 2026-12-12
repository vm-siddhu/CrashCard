import { ArrowRight, Layers, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export function SampleIncidentPreview({ isBusy, onSeeSample }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
          Sample incident preview
        </span>
        <span className="rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
          ERROR
        </span>
      </div>

      <h2 className="mt-3 text-base font-semibold">
        What broke: PostgreSQL connection refused on port 5432
      </h2>
      <p className="mt-1 text-sm text-[var(--muted-foreground)]">
        CrashCard found the earliest database failure at line 6 and collapsed downstream
        HTTP 500 errors so you do not chase symptoms.
      </p>

      <div className="mt-4 rounded-lg border border-[var(--border)] bg-slate-950 p-3 font-mono text-xs text-slate-200">
        <div className="text-slate-400">
          Line 4: Connecting to postgres://app:[REDACTED:DB_URL]@127.0.0.1:5432/prod
        </div>
        <div className="mt-1 border-l-2 border-red-500 pl-2 text-red-200">
          Line 6: ERROR connect ECONNREFUSED 127.0.0.1:5432
        </div>
        <div className="mt-1 text-slate-400">
          Lines 7–14: 4 cascading HTTP 500 / pool errors collapsed
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-xs text-[var(--muted-foreground)]">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
            Secrets hidden locally
          </span>
          <span className="inline-flex items-center gap-1">
            <Layers className="h-3.5 w-3.5 text-[var(--accent)]" />
            Trigger separated
          </span>
        </div>

        <Button
          type="button"
          disabled={isBusy}
          onClick={onSeeSample}
          className="bg-[var(--accent)] text-[var(--accent-foreground)] hover:opacity-90"
        >
          {isBusy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ArrowRight className="h-4 w-4" />
          )}
          See a sample incident
        </Button>
      </div>
    </div>
  );
}
