import { useState } from "react";
import { cn } from "@/lib/utils";

export interface LogContextLine {
  lineNumber: number;
  text: string;
}

export interface LogContextViewerProps {
  contextLines: readonly LogContextLine[];
  triggerLine: number;
  className?: string;
}

const MASK_TOKEN_RE = /(\[[A-Z][A-Z0-9_]*_\d+\])/g;

function renderLineTokens(
  text: string,
  selectedToken: string | null,
  onToggleToken: (token: string) => void
) {
  const parts = text.split(MASK_TOKEN_RE);
  return parts.map((part, idx) => {
    if (!/^\[[A-Z][A-Z0-9_]*_\d+\]$/.test(part)) {
      return <span key={idx}>{part}</span>;
    }
    const isSelected = selectedToken === part;
    return (
      <button
        key={`${part}-${idx}`}
        type="button"
        onClick={() => onToggleToken(part)}
        title="Masked locally by Privacy Shield — click to inspect category"
        className={`mx-0.5 inline rounded border px-1 py-0 text-[11px] font-medium transition-colors ${
          isSelected
            ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]"
            : "border-zinc-700 bg-zinc-800 text-zinc-100 hover:border-[var(--accent)]"
        }`}
      >
        {part}
      </button>
    );
  });
}

export function LogContextViewer({
  contextLines,
  triggerLine,
  className
}: LogContextViewerProps) {
  const [selectedToken, setSelectedToken] = useState<string | null>(null);

  function toggleToken(token: string) {
    setSelectedToken((prev) => (prev === token ? null : token));
  }

  return (
    <div className="space-y-2">
      <div
        className={cn(
          "overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-200",
          className
        )}
      >
        {contextLines.map((line) => {
          const isTriggerLine = line.lineNumber === triggerLine;
          return (
            <div
              key={line.lineNumber}
              className={
                isTriggerLine
                  ? "-mx-3 flex items-start border-l-2 border-red-500 bg-red-950/60 px-3 py-0.5 text-red-100"
                  : "flex items-start py-0.5"
              }
            >
              <span
                className={`inline-block w-12 shrink-0 select-none pr-3 text-right ${
                  isTriggerLine ? "text-red-300" : "text-zinc-500"
                }`}
              >
                {line.lineNumber}
              </span>
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                {renderLineTokens(line.text, selectedToken, toggleToken)}
              </span>
            </div>
          );
        })}
      </div>

      {selectedToken && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--muted)] px-3 py-2 text-xs">
          <span>
            <code className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-zinc-100">{selectedToken}</code>{" "}
            masked locally in your browser (category:{" "}
            <strong>{selectedToken.replace(/^\[|_\d+\]$/g, "").replace(/_/g, " ").toLowerCase()}</strong>).
          </span>
          <button
            type="button"
            onClick={() => setSelectedToken(null)}
            className="text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
