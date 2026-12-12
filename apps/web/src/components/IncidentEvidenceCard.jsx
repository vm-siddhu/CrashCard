import { CheckCircle2, GitCommitHorizontal, Info } from "lucide-react";

function strengthBadgeClass(strength) {
  if (strength === "strong") {
    return "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]";
  }
  if (strength === "some") {
    return "border-[var(--border)] bg-[var(--muted)] text-[var(--foreground)]";
  }
  return "border-dashed border-[var(--border)] text-[var(--muted-foreground)]";
}

export function IncidentEvidenceCard({ release, evidence }) {
  const strength = evidence?.strength || "not enough evidence";
  const items = evidence?.items || [];
  const hasChangedFileMatch = items.some((i) => i.kind === "changed_file" && i.matched);
  const releasePrefix = hasChangedFileMatch ? "Matched release:" : "Latest release before this error:";

  return (
    <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Release &amp; cause evidence</h2>
        <span className={`rounded-full border px-3 py-0.5 text-xs font-semibold ${strengthBadgeClass(strength)}`}>
          Evidence: {strength}
        </span>
      </div>

      {release ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <GitCommitHorizontal className="h-4 w-4 text-[var(--accent)]" />
              {releasePrefix} {release.version}
              {release.commitSha ? ` (${release.commitSha.slice(0, 8)})` : ""}
            </span>
            <span className="text-[var(--muted-foreground)]">
              Deployed {new Date(release.deployedAt).toLocaleString()}
            </span>
          </div>
          {release.changedFiles?.length > 0 && (
            <p className="mt-1.5 text-[var(--muted-foreground)]">
              Changed files: {release.changedFiles.slice(0, 5).join(", ")}
              {release.changedFiles.length > 5 ? ` (+${release.changedFiles.length - 5} more)` : ""}
            </p>
          )}
        </div>
      ) : (
        <p className="text-xs text-[var(--muted-foreground)]">
          No release recorded before this incident. Send deploys to POST /api/ingest/releases to link releases.
        </p>
      )}

      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item.kind} className="rounded-lg border border-[var(--border)] p-3 text-xs">
            <div className="flex items-start gap-2">
              {item.matched ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              ) : (
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--muted-foreground)]" />
              )}
              <span className={item.matched ? "font-medium" : "text-[var(--muted-foreground)]"}>
                {item.summary}
              </span>
            </div>
            {item.lines?.length > 0 && (
              <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words rounded bg-slate-950 p-2 font-mono text-xs text-slate-200">
                {item.lines.join("\n")}
              </pre>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
