import { Layers, ShieldCheck } from "lucide-react";

export function SampleIncidentPreview() {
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
        CrashCard pinpointed the root cause at line 6 and collapsed downstream HTTP 500 errors so you do not chase symptoms.
      </p>

      <div className="mt-4 rounded-lg border border-zinc-800 bg-zinc-950 p-3.5 font-mono text-xs text-zinc-200">
        <div className="text-zinc-400">
          Line 4: Connecting to postgres://app:[DB_URL_1]@127.0.0.1:5432/prod
        </div>
        <div className="mt-1.5 border-l-2 border-red-500 pl-2 text-red-200">
          Line 6: ERROR connect ECONNREFUSED 127.0.0.1:5432
        </div>
        <div className="mt-1.5 text-zinc-400">
          Lines 7–14: 4 cascading HTTP 500 / pool errors collapsed
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-[var(--muted-foreground)]">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
          Secrets hidden locally
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 text-[var(--accent)]" />
          Root cause separated from cascades
        </span>
      </div>
    </div>
  );
}
