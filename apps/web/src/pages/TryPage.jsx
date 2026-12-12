import { MAX_INPUT_BYTES, MAX_INPUT_LINES, measureInput, trimOversizedInput } from "@crashcard/core";
import { AlertTriangle, ArrowRight, Loader2, Scissors, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { SampleChipPicker } from "@/components/SampleChipPicker";
import { SecretScrubPreview } from "@/components/SecretScrubPreview";
import { Button } from "@/components/ui/button";

export function TryPage({
  rawText, reviewData, allowUnmasked, manualMasks, isBusy, workerError,
  onChangeRawText, onScrubInPlace, onToggleUnmaskValue, onAddManualMask, onRemoveManualMask, onAnalyzeScrubbed
}) {
  const [selectedSampleId, setSelectedSampleId] = useState(null);
  const [fileError, setFileError] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);
  const metrics = useMemo(() => measureInput(rawText), [rawText]);
  const isEmpty = rawText.trim().length === 0;
  const isOverLimit = metrics.exceedsBytes || metrics.exceedsLines;

  useEffect(() => {
    if (isEmpty || isOverLimit) return;
    const timer = setTimeout(() => onScrubInPlace(rawText), 200);
    return () => clearTimeout(timer);
  }, [rawText, isEmpty, isOverLimit, onScrubInPlace]);

  async function readLogFile(file) {
    setFileError(null);
    setSelectedSampleId(null);
    const name = file.name.toLowerCase();
    const isText = name.endsWith(".log") || name.endsWith(".txt") || file.type.startsWith("text/") || file.type === "";
    if (!isText) {
      setFileError("Please drop a plain .log or .txt file.");
      return;
    }
    onChangeRawText(await file.text());
  }

  function handleFileInput(event) {
    const file = event.target.files?.[0];
    if (file) void readLogFile(file);
    event.target.value = "";
  }

  function handleDropFile(event) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void readLogFile(file);
  }

  function handleSelectSample(sample) {
    setFileError(null);
    setSelectedSampleId(sample.id);
    onChangeRawText(sample.content);
  }

  return (
    <section className="space-y-5">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Try CrashCard</h1>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">
              Paste a crash log below. Secrets are masked on this same screen before anything is analyzed.
            </p>
          </div>
          <div className="flex gap-2">
            <input ref={fileInputRef} type="file" accept=".log,.txt,text/plain" onChange={handleFileInput} className="hidden" />
            <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-4 w-4" />
              Load file
            </Button>
            {!isEmpty && (
              <Button type="button" variant="outline" size="sm" onClick={() => { setSelectedSampleId(null); onChangeRawText(""); }}>
                Clear
              </Button>
            )}
          </div>
        </div>

        <SampleChipPicker
          selectedSampleId={selectedSampleId}
          rawText={rawText}
          onSelectSample={handleSelectSample}
        />

        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDropFile}
          className={`mt-3 rounded-lg border ${isDragging ? "border-[var(--accent)]" : "border-[var(--border)]"}`}
        >
          <textarea
            value={rawText}
            onChange={(e) => { setSelectedSampleId(null); setFileError(null); onChangeRawText(e.target.value); }}
            rows={9}
            placeholder="Paste stack trace, server log, or build failure output..."
            className="w-full resize-y rounded-lg bg-[var(--background)] p-3 font-mono text-xs leading-relaxed focus:outline-none"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--muted-foreground)]">
          <span>
            {metrics.lineCount.toLocaleString()} / {MAX_INPUT_LINES.toLocaleString()} lines ·{" "}
            {(metrics.byteLength / 1024).toFixed(1)} KB / {Math.round(MAX_INPUT_BYTES / (1024 * 1024))} MB
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {isOverLimit && (
              <Button type="button" size="sm" variant="outline" onClick={() => onChangeRawText(trimOversizedInput(rawText))}>
                <Scissors className="h-3.5 w-3.5" />
                Trim to limit
              </Button>
            )}
            <Button
              type="button"
              disabled={isEmpty || isOverLimit || isBusy || !reviewData}
              onClick={() => reviewData && onAnalyzeScrubbed(reviewData.result.text)}
              className="bg-[var(--accent)] text-[var(--accent-foreground)] hover:opacity-90"
            >
              {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              Analyze scrubbed log
            </Button>
          </div>
        </div>

        {(fileError || workerError || isOverLimit) && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3 text-xs text-[var(--foreground)]">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--accent)]" />
            <span>{fileError || workerError || "Input exceeds the 2 MB / 20,000-line demo limit. Trim it to continue."}</span>
          </div>
        )}
      </div>

      <SecretScrubPreview
        rawText={rawText}
        reviewData={reviewData}
        isBusy={isBusy}
        allowUnmasked={allowUnmasked}
        manualMasks={manualMasks}
        onToggleUnmaskValue={onToggleUnmaskValue}
        onAddManualMask={onAddManualMask}
        onRemoveManualMask={onRemoveManualMask}
      />
    </section>
  );
}
