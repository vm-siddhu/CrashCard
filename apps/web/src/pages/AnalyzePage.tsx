import {
  MAX_INPUT_BYTES,
  MAX_INPUT_LINES,
  measureInput,
  trimOversizedInput
} from "@crashcard/core";
import { AlertTriangle, FileText, Scissors, ShieldCheck, Upload } from "lucide-react";
import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Button } from "@/components/ui/button";
import { ALL_SAMPLES } from "@/lib/samples";

export interface AnalyzePageProps {
  rawText: string;
  isScrubbing: boolean;
  workerError: string | null;
  onChangeRawText: (nextText: string) => void;
  onRunScrub: (textToScrub: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AnalyzePage({
  rawText,
  isScrubbing,
  workerError,
  onChangeRawText,
  onRunScrub
}: AnalyzePageProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [selectedSampleId, setSelectedSampleId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const metrics = useMemo(() => measureInput(rawText), [rawText]);
  const isEmpty = rawText.trim().length === 0;
  const isOverLimit = metrics.exceedsBytes || metrics.exceedsLines;
  const bytesPercent = Math.min(100, Math.round((metrics.byteLength / MAX_INPUT_BYTES) * 100));
  const linesPercent = Math.min(100, Math.round((metrics.lineCount / MAX_INPUT_LINES) * 100));
  const activeSampleId =
    selectedSampleId &&
    ALL_SAMPLES.some((sample) => sample.id === selectedSampleId && sample.content === rawText)
      ? selectedSampleId
      : null;

  async function readUploadedFile(file: File): Promise<void> {
    setFileError(null);
    setSelectedSampleId(null);
    const lowerName = file.name.toLowerCase();
    const isAllowedType =
      lowerName.endsWith(".log") ||
      lowerName.endsWith(".txt") ||
      file.type.startsWith("text/") ||
      file.type === "";

    if (!isAllowedType) {
      setFileError("Please drop a .log or .txt file.");
      return;
    }

    const content = await file.text();
    onChangeRawText(content);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.target.files?.[0];
    if (!file) return;
    void readUploadedFile(file);
    event.target.value = "";
  }

  function handleDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files[0];
    if (!file) return;
    void readUploadedFile(file);
  }

  function handleTrim(): void {
    setSelectedSampleId(null);
    const trimmed = trimOversizedInput(rawText);
    onChangeRawText(trimmed);
  }

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Paste or Drop a Crash Log
            </h1>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">
              Secrets and PII are masked locally in a browser Web Worker before anything leaves this
              tab.
            </p>
          </div>
          <div className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            Local-only scrubber
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Try a Real Crash (Fake Secrets Included)
          </div>
          <div className="flex flex-wrap gap-2">
            {ALL_SAMPLES.map((sample) => {
              const isSelected = activeSampleId === sample.id;
              return (
                <Button
                  key={sample.id}
                  type="button"
                  variant={isSelected ? "default" : "outline"}
                  size="sm"
                  aria-pressed={isSelected}
                  className={
                    isSelected
                      ? "ring-2 ring-[var(--ring)] ring-offset-1"
                      : sample.isHealthy
                        ? "border-emerald-300 text-emerald-800 dark:border-emerald-700 dark:text-emerald-300"
                        : undefined
                  }
                  onClick={() => {
                    setFileError(null);
                    setSelectedSampleId(sample.id);
                    onChangeRawText(sample.content);
                  }}
                  title={sample.subtitle}
                >
                  <FileText className="h-3.5 w-3.5" />
                  {sample.title}
                </Button>
              );
            })}
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`mt-4 rounded-lg border-2 border-dashed p-3 transition-colors ${
            isDragging
              ? "border-slate-900 bg-slate-50 dark:border-slate-300 dark:bg-slate-800/60"
              : "border-[var(--border)] bg-transparent"
          }`}
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="log-input" className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Drag &amp; drop a <code>.log</code> / <code>.txt</code> file or paste below
            </label>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".log,.txt,text/plain"
                className="hidden"
                onChange={handleFileChange}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                Choose File
              </Button>
              {!isEmpty && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFileError(null);
                    setSelectedSampleId(null);
                    onChangeRawText("");
                  }}
                >
                  Clear
                </Button>
              )}
            </div>
          </div>

          <textarea
            id="log-input"
            value={rawText}
            onChange={(e) => {
              setFileError(null);
              setSelectedSampleId(null);
              onChangeRawText(e.target.value);
            }}
            placeholder="Paste terminal output, Docker/Render deploy logs, Node/Python stack traces..."
            rows={14}
            spellCheck={false}
            className="w-full resize-y rounded-md border border-[var(--border)] bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900"
          />

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>Size</span>
                <span className={metrics.exceedsBytes ? "font-semibold text-red-600 dark:text-red-400" : ""}>
                  {formatBytes(metrics.byteLength)} / 2.00 MB
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className={`h-full transition-all ${
                    metrics.exceedsBytes ? "bg-red-600" : "bg-slate-900 dark:bg-slate-200"
                  }`}
                  style={{ width: `${bytesPercent}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>Lines</span>
                <span className={metrics.exceedsLines ? "font-semibold text-red-600 dark:text-red-400" : ""}>
                  {metrics.lineCount.toLocaleString()} / {MAX_INPUT_LINES.toLocaleString()} lines
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className={`h-full transition-all ${
                    metrics.exceedsLines ? "bg-red-600" : "bg-slate-900 dark:bg-slate-200"
                  }`}
                  style={{ width: `${linesPercent}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {fileError && (
          <div className="mt-3 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {fileError}
          </div>
        )}

        {metrics.looksBinary && (
          <div className="mt-3 flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            This input looks like binary or unreadable control characters. Please paste plain text
            crash logs for best results.
          </div>
        )}

        {isOverLimit && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Input exceeds the 2 MB / 20,000-line browser limit. Trim to keep the first 2,000
                startup lines and last 5,000 crash lines.
              </span>
            </div>
            <Button type="button" size="sm" variant="default" onClick={handleTrim}>
              <Scissors className="h-3.5 w-3.5" />
              Trim to First 2,000 + Last 5,000 Lines
            </Button>
          </div>
        )}

        {workerError && (
          <div className="mt-3 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {workerError}
          </div>
        )}

        <div className="mt-5 flex items-center justify-between gap-3">
          <span className="text-xs text-[var(--muted-foreground)]">
            Zero network requests are made while scrubbing.
          </span>
          <Button
            type="button"
            disabled={isEmpty || isOverLimit || isScrubbing}
            onClick={() => onRunScrub(rawText)}
          >
            {isScrubbing ? "Scrubbing in Worker..." : "Scrub & Review Secrets"}
          </Button>
        </div>
      </div>
    </section>
  );
}
