import { ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { BrowserRouter, Link, Route, Routes, useNavigate } from "react-router-dom";
import { AnalyzePage } from "@/pages/AnalyzePage";
import { ReviewPage, type ReviewData } from "@/pages/ReviewPage";
import type { WorkerRequest, WorkerResponse } from "@/workers/analyze.worker";

function isWorkerResponse(value: unknown): value is WorkerResponse {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return record["type"] === "SCRUB_RESULT" || record["type"] === "ERROR";
}

function CrashCardShell() {
  const navigate = useNavigate();
  const workerRef = useRef<Worker | null>(null);
  const nextRequestIdRef = useRef(1);
  const pendingNavigateRef = useRef(false);

  const [rawText, setRawText] = useState("");
  const [allowUnmasked, setAllowUnmasked] = useState<string[]>([]);
  const [manualMasks, setManualMasks] = useState<string[]>([]);
  const [reviewData, setReviewData] = useState<ReviewData | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [workerError, setWorkerError] = useState<string | null>(null);

  useEffect(() => {
    const worker = new Worker(new URL("./workers/analyze.worker.ts", import.meta.url), {
      type: "module"
    });
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<unknown>) => {
      if (!isWorkerResponse(event.data)) return;
      const msg = event.data;
      if (msg.requestId !== nextRequestIdRef.current - 1 && msg.requestId !== -1) {
        return;
      }

      setIsScrubbing(false);
      if (msg.type === "ERROR") {
        setWorkerError(msg.message);
        pendingNavigateRef.current = false;
        return;
      }

      setWorkerError(null);
      setReviewData({
        preprocessedText: msg.preprocessedText,
        truncatedLinesCount: msg.truncatedLinesCount,
        result: msg.result,
        matches: msg.matches,
        elapsedMs: msg.elapsedMs
      });

      if (pendingNavigateRef.current) {
        pendingNavigateRef.current = false;
        navigate("/review");
      }
    };

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, [navigate]);

  const dispatchScrub = useCallback(
    (text: string, nextAllowUnmasked: string[], nextManualMasks: string[], shouldNavigate: boolean) => {
      if (!workerRef.current) return;
      const requestId = nextRequestIdRef.current++;
      pendingNavigateRef.current = shouldNavigate;
      setIsScrubbing(true);
      setWorkerError(null);

      const request: WorkerRequest = {
        type: "SCRUB",
        requestId,
        rawText: text,
        allowUnmasked: nextAllowUnmasked,
        manualMasks: nextManualMasks
      };
      workerRef.current.postMessage(request);
    },
    []
  );

  function handleChangeRawText(nextText: string): void {
    setRawText(nextText);
    setAllowUnmasked([]);
    setManualMasks([]);
    setReviewData(null);
    setWorkerError(null);
  }

  function handleRunScrub(textToScrub: string): void {
    dispatchScrub(textToScrub, allowUnmasked, manualMasks, true);
  }

  function handleToggleUnmaskValue(rawValue: string): void {
    const exists = allowUnmasked.includes(rawValue);
    const nextAllow = exists
      ? allowUnmasked.filter((item) => item !== rawValue)
      : [...allowUnmasked, rawValue];
    setAllowUnmasked(nextAllow);
    dispatchScrub(rawText, nextAllow, manualMasks, false);
  }

  function handleAddManualMask(needle: string): void {
    const nextAllow = allowUnmasked.filter((item) => item !== needle);
    const nextManual = manualMasks.includes(needle) ? manualMasks : [...manualMasks, needle];
    setAllowUnmasked(nextAllow);
    setManualMasks(nextManual);
    dispatchScrub(rawText, nextAllow, nextManual, false);
  }

  function handleRemoveManualMask(needle: string): void {
    const nextManual = manualMasks.filter((item) => item !== needle);
    setManualMasks(nextManual);
    dispatchScrub(rawText, allowUnmasked, nextManual, false);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-[var(--border)] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-2 font-semibold text-slate-900">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            <span>CrashCard</span>
          </Link>
          <nav className="flex items-center gap-4 text-xs font-medium text-slate-600">
            <Link to="/" className="hover:text-slate-900">
              Analyze
            </Link>
            <Link to="/review" className="hover:text-slate-900">
              Review
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <Routes>
          <Route
            path="/"
            element={
              <AnalyzePage
                rawText={rawText}
                isScrubbing={isScrubbing}
                workerError={workerError}
                onChangeRawText={handleChangeRawText}
                onRunScrub={handleRunScrub}
              />
            }
          />
          <Route
            path="/review"
            element={
              <ReviewPage
                reviewData={reviewData}
                allowUnmasked={allowUnmasked}
                manualMasks={manualMasks}
                isScrubbing={isScrubbing}
                onToggleUnmaskValue={handleToggleUnmaskValue}
                onAddManualMask={handleAddManualMask}
                onRemoveManualMask={handleRemoveManualMask}
              />
            }
          />
          <Route
            path="*"
            element={
              <AnalyzePage
                rawText={rawText}
                isScrubbing={isScrubbing}
                workerError={workerError}
                onChangeRawText={handleChangeRawText}
                onRunScrub={handleRunScrub}
              />
            }
          />
        </Routes>
      </main>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <CrashCardShell />
    </BrowserRouter>
  );
}
