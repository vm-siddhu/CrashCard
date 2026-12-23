import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import { formatLineSpan } from "@/lib/markdown";

export function CascadeGroupsCard({ cascadeGroups, cascadeTotalEvents }) {
  const [expanded, setExpanded] = useState(false);

  if (cascadeGroups.length === 0) return null;

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="inline-flex items-center gap-1.5 text-sm font-medium"
      >
        {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        Related errors collapsed ({cascadeTotalEvents} event(s) in {cascadeGroups.length} group(s))
      </button>

      {expanded && (
        <ul className="mt-3 space-y-2 font-mono text-xs">
          {cascadeGroups.map((group, idx) => (
            <li key={idx} className="rounded border border-[var(--border)] bg-[var(--muted)] p-2">
              [{group.severity}] {group.count}x ({formatLineSpan(group)}): {group.sample}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
