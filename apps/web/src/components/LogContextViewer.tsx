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

export function LogContextViewer({
  contextLines,
  triggerLine,
  className
}: LogContextViewerProps) {
  return (
    <div
      className={cn(
        "mt-3 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-200",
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
                isTriggerLine ? "text-red-300" : "text-slate-500"
              }`}
            >
              {line.lineNumber}
            </span>
            <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">{line.text}</span>
          </div>
        );
      })}
    </div>
  );
}
