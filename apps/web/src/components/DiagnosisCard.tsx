import type { Confidence, Diagnosis, Severity } from "@crashcard/core";
import { Terminal } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function confidenceBadgeClass(confidence: Confidence): string {
  if (confidence === "high") {
    return "border-emerald-300 bg-emerald-100 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-200";
  }
  if (confidence === "medium") {
    return "border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-200";
  }
  return "border-rose-300 bg-rose-100 text-rose-900 dark:border-rose-700 dark:bg-rose-950/70 dark:text-rose-200";
}

export function severityBadgeClass(severity: Severity): string {
  if (severity === "FATAL") {
    return "border-red-400 bg-red-100 text-red-900 dark:border-red-700 dark:bg-red-950/70 dark:text-red-200";
  }
  if (severity === "ERROR") {
    return "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-200";
  }
  if (severity === "WARN") {
    return "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200";
  }
  return "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300";
}

export interface DiagnosisCardProps {
  diagnosis: Diagnosis;
  fixesLabel: string;
  severity?: Severity;
  classKey?: string | null;
  headingAs?: "h1" | "h3";
  showEvidenceLines?: boolean;
  interactiveChecklist?: boolean;
  checkedSteps?: Record<number, boolean>;
  onToggleStep?: (index: number) => void;
}

export function DiagnosisCard({
  diagnosis,
  fixesLabel,
  severity,
  classKey,
  headingAs = "h3",
  showEvidenceLines = false,
  interactiveChecklist = false,
  checkedSteps,
  onToggleStep
}: DiagnosisCardProps) {
  const HeadingTag = headingAs;

  return (
    <div className="space-y-3">
      <div>
        {severity !== undefined ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={severityBadgeClass(severity)}>{severity}</Badge>
            <Badge className={confidenceBadgeClass(diagnosis.confidence)}>
              {diagnosis.confidence} confidence
            </Badge>
            {classKey && <Badge variant="outline">{classKey}</Badge>}
          </div>
        ) : null}

        <div className={`flex flex-wrap items-center gap-2 ${severity !== undefined ? "mt-2" : ""}`}>
          <HeadingTag
            className={headingAs === "h1" ? "text-lg font-semibold" : "text-base font-semibold"}
          >
            {diagnosis.headline}
          </HeadingTag>
          {severity === undefined && (
            <Badge className={confidenceBadgeClass(diagnosis.confidence)}>
              {diagnosis.confidence} confidence
            </Badge>
          )}
        </div>

        <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">{diagnosis.explanation}</p>
        <p className="mt-1.5 text-xs text-[var(--muted-foreground)]">
          <strong>Why this is the trigger:</strong> {diagnosis.whyThisIsTheTrigger}
        </p>
      </div>

      {showEvidenceLines && diagnosis.evidenceLines.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[var(--muted-foreground)]">Evidence lines:</span>
          {diagnosis.evidenceLines.map((ln) => (
            <Badge key={ln} variant="outline">
              Line {ln}
            </Badge>
          ))}
        </div>
      )}

      {diagnosis.fixes.length > 0 && (
        <div className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold">{fixesLabel}</span>
            {interactiveChecklist && (
              <span className="text-[11px] text-[var(--muted-foreground)]">
                Checkboxes stay local in this tab
              </span>
            )}
          </div>

          <ul className="space-y-2 text-xs">
            {diagnosis.fixes.map((fix, idx) => {
              const checked = Boolean(checkedSteps?.[idx]);
              return (
                <li
                  key={idx}
                  className="rounded-md border border-[var(--border)] bg-[var(--card)] p-2.5"
                >
                  {interactiveChecklist ? (
                    <label className="flex cursor-pointer items-start gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleStep?.(idx)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300"
                      />
                      <span className={checked ? "line-through opacity-60" : ""}>{fix.step}</span>
                    </label>
                  ) : (
                    <div>{fix.step}</div>
                  )}
                  {fix.command && (
                    <div
                      className={`mt-1.5 flex items-center gap-1.5 rounded bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-slate-100 ${
                        interactiveChecklist ? "ml-6" : ""
                      }`}
                    >
                      <Terminal className="h-3 w-3 shrink-0 text-slate-400" />
                      <span className="break-all">{fix.command}</span>
                    </div>
                  )}
                  {fix.caution && (
                    <div
                      className={`mt-1 text-[11px] text-amber-800 dark:text-amber-300 ${
                        interactiveChecklist ? "ml-6" : ""
                      }`}
                    >
                      Caution: {fix.caution}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
