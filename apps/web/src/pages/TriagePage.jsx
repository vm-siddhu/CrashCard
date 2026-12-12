import { MAX_INPUT_BYTES, MAX_INPUT_LINES, measureInput, trimOversizedInput } from "@crashcard/core";
import { AlertTriangle, ArrowRight, Loader2, Scissors, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { LargeFilePanel } from "@/components/LargeFilePanel";
import { SampleChipPicker } from "@/components/SampleChipPicker";
import { SecretScrubPreview } from "@/components/SecretScrubPreview";
import { TriageResultsView } from "@/components/TriageResultsView";
import { Button } from "@/components/ui/button";
import { ALL_SAMPLES } from "@/lib/samples";

export function TriagePage({
  rawText, reviewData, analysisData, allowUnmasked, manualMasks, isBusy, workerError,
  onChangeRawText, onScrubInPlace, onOpenSample, onToggleUnmaskValue, onAddManualMask,
  onRemoveManualMask, onAnalyzeScrubbed, onChangeRunScope, onResetAnalysis
}) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [selectedSampleId, setSelectedSampleId] = useState(null);
  const [largeFile, setLargeFile] = useState(null);
  const [uploadMode, setUploadMode] = useState(false);
  const [fileError, setFileError] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);
  const metrics = useMemo(() => measureInput(rawText), [rawText]);
  const isEmpty = rawText.trim().length === 0;
  const isOverLimit = metrics.exceedsBytes || metrics.exceedsLines;

  useEffect(() => {
    const modeParam = searchParams.get("mode");
    if (modeParam === "upload") {
      setUploadMode(true);
      navigate("/triage", { replace: true });
      return;
    }
    const sampleParam = searchParams.get("sample");
    if (!sampleParam) return;
    const match = ALL_SAMPLES.find(
      (s) => s.id === sampleParam || (sampleParam === "postgres" && s.id === "01-postgres-refused")
    );
    if (match) {
      setSelectedSampleId(match.id);
      setLargeFile(null);
      setUploadMode(false);
      onOpenSample(match.content);
    }
    navigate("/triage", { replace: true });
  }, [searchParams, navigate, onOpenSample]);

  useEffect(() => {
    if (isEmpty || isOverLimit || analysisData || largeFile) return;
    const timer = setTimeout(() => onScrubInPlace(rawText), 200);
    return () => clearTimeout(timer);
  }, [rawText, isEmpty, isOverLimit, analysisData, largeFile, onScrubInPlace]);

  async function handlePickedFile(file) {
    setFileError(null);
    setSelectedSampleId(null);
    const name = file.name.toLowerCase();
    const isText = name.endsWith(".log") || name.endsWith(".txt") || file.type.startsWith("text/") || file.type === "";
    if (!isText) {
      setFileError("Please choose a plain .log or .txt file.");
      return;
    }
    if (file.size > MAX_INPUT_BYTES) {
      setLargeFile(file);
      return;
    }
    setLargeFile(null);
    onChangeRawText(await file.text());
  }

  function handleKeyDown(event) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && reviewData && !isEmpty && !isOverLimit && !isBusy) {
      event.preventDefault();
      onAnalyzeScrubbed(reviewData.result.text);
    }
  }

  if (analysisData) {
    return (
      <TriageResultsView
        analysisData={analysisData}
        redactionCounts={reviewData?.result.counts ?? {}}
        onChangeRunScope={onChangeRunScope}
        onReset={() => { setSelectedSampleId(null); setLargeFile(null); onResetAnalysis(); }}
      />
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Triage Workbench</h1>
          <p className="text-xs text-[var(--muted-foreground)]">
            Paste or drop a log up to 2 MB to analyze locally, or drop larger logs (&gt; 2 MB) to stream securely into a project.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input ref={fileInputRef} type="file" accept=".log,.txt,text/plain" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handlePickedFile(f); e.target.value = ""; }} className="hidden" />
          <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" /> Load file
          </Button>
          {(!isEmpty || largeFile) && (
            <Button type="button" variant="ghost" size="sm" onClick={() => { setSelectedSampleId(null); setLargeFile(null); onChangeRawText(""); }}>
              Clear
            </Button>
          )}
        </div>
      </div>

      {largeFile || uploadMode ? (
        <LargeFilePanel
          file={largeFile}
          onSelectFile={(f) => setLargeFile(f)}
          onClearFile={() => { setLargeFile(null); setUploadMode(false); }}
        />
      ) : (
        <>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
            <SampleChipPicker selectedSampleId={selectedSampleId} rawText={rawText} onSelectSample={(s) => { setFileError(null); setSelectedSampleId(s.id); onChangeRawText(s.content); }} />

            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => { e.preventDefault(); setIsDragging(false); const f = e.dataTransfer.files[0]; if (f) void handlePickedFile(f); }}
              className={`mt-3 rounded-lg border ${isDragging ? "border-[var(--accent)]" : "border-[var(--border)]"}`}
            >
              <textarea
                value={rawText}
                onKeyDown={handleKeyDown}
                onChange={(e) => { setSelectedSampleId(null); setFileError(null); onChangeRawText(e.target.value); }}
                rows={10}
                placeholder="Paste stack trace, server log, or build failure output... (Ctrl/Cmd + Enter to analyze)"
                className="w-full resize-y rounded-lg bg-[var(--background)] p-3.5 font-mono text-xs leading-relaxed focus:outline-none"
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--muted-foreground)]">
              <span className="font-mono">
                {metrics.lineCount.toLocaleString()} / {MAX_INPUT_LINES.toLocaleString()} lines · {(metrics.byteLength / 1024).toFixed(1)} KB / {Math.round(MAX_INPUT_BYTES / (1024 * 1024))} MB
              </span>
              <div className="flex items-center gap-2">
                {isOverLimit && (
                  <Button type="button" size="sm" variant="outline" onClick={() => onChangeRawText(trimOversizedInput(rawText))}>
                    <Scissors className="h-3.5 w-3.5" /> Trim to limit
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
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3 text-xs">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                <span>{fileError || workerError || "Pasted log exceeds 2 MB / 20,000 lines. Trim it or drop it as a file to stream."}</span>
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
        </>
      )}
    </section>
  );
}
