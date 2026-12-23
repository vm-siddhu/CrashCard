import { BarChart3 } from "lucide-react";
import { useEffect, useState } from "react";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:4000"
).replace(/\/+$/, "");

function SplitTable({ title, splitData }) {
  if (!splitData) return null;
  const rows = [
    ["First error line", splitData.methods?.firstErrorLine],
    ["Last error line", splitData.methods?.lastErrorLine],
    ["AI alone", splitData.methods?.aiAlone],
    ["CrashCard rules", splitData.methods?.crashCardRules],
    ["CrashCard with AI", splitData.methods?.crashCardWithAi]
  ];

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <h2 className="font-semibold capitalize">{title} split</h2>
        <span className="text-xs text-[var(--muted-foreground)]">
          Cases evaluated: {splitData.caseCount ?? 0} · Updated{" "}
          {splitData.generatedAt ? new Date(splitData.generatedAt).toLocaleString() : "n/a"}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--border)] text-[var(--muted-foreground)]">
            <tr>
              <th className="py-2 pr-4">Method</th>
              <th className="py-2 pr-4">Correct</th>
              <th className="py-2 pr-4">Total</th>
              <th className="py-2 pr-4">Accuracy</th>
              <th className="py-2 pr-4">Skipped</th>
              <th className="py-2">Errors</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {rows.map(([label, stats]) => (
              <tr key={label}>
                <td className="py-2 pr-4 font-medium">{label}</td>
                <td className="py-2 pr-4">{stats ? stats.correct : "—"}</td>
                <td className="py-2 pr-4">{stats ? stats.total : "—"}</td>
                <td className="py-2 pr-4">{stats ? `${stats.percent}%` : "—"}</td>
                <td className="py-2 pr-4">{stats ? stats.skipped : "—"}</td>
                <td className="py-2">{stats ? stats.errors : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function BenchmarksPage() {
  const [state, setState] = useState({ loading: true, data: null, error: null });

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE_URL}/api/benchmarks`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => { if (!cancelled) setState({ loading: false, data, error: null }); })
      .catch((err) => {
        if (!cancelled) setState({ loading: false, data: null, error: err?.message || "Could not load benchmarks." });
      });
    return () => { cancelled = true; };
  }, []);

  const results = state.data?.results;

  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <h1 className="flex items-center gap-2 text-lg font-semibold">
          <BarChart3 className="h-5 w-5 text-[var(--accent)]" />
          Root-cause benchmark
        </h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Compares first error line, last error line, AI alone, CrashCard rules, and CrashCard with AI on labelled failure logs scored by exact trigger line.
        </p>
      </div>

      {state.loading && (
        <div className="space-y-3">
          <div className="h-12 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--card)]" />
          <div className="h-36 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--card)]" />
        </div>
      )}

      {state.error && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 text-sm text-[var(--muted-foreground)]">
          Could not reach /api/benchmarks ({state.error}).
        </div>
      )}

      {!state.loading && !state.error && (!state.data?.available || !results) && (
        <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 text-sm shadow-sm">
          <p className="font-semibold">Status: not measured yet</p>
          <p className="text-xs text-[var(--muted-foreground)]">
            No <code>bench/results.json</code> file is present. Add your real failure logs into <code>bench/cases/</code>, mark each case in <code>bench/labels.json</code>, and run:
          </p>
          <pre className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3 font-mono text-xs">
            {"npm run bench -- --split tune\nnpm run bench -- --split eval"}
          </pre>
        </div>
      )}

      {!state.loading && !state.error && state.data?.available && results && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 text-xs text-[var(--muted-foreground)]">
            Scoring rule: <strong>{results.scoringRule || "exact_trueTriggerLine"}</strong> · Input limits:{" "}
            {results.inputLimits ? `${Math.round(results.inputLimits.maxBytes / (1024 * 1024))} MB / ${results.inputLimits.maxLines} lines` : "default"}
          </div>
          <SplitTable title="tune" splitData={results.tune} />
          <SplitTable title="eval" splitData={results.eval} />
        </div>
      )}
    </section>
  );
}
