import { Moon, ShieldCheck, Sun } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { BrowserRouter, Link, Route, Routes, useNavigate } from "react-router-dom";
import { ThemeContext, applyTheme, getInitialTheme, saveTheme, type ThemeMode } from "@/lib/theme";
import { AboutPage } from "@/pages/AboutPage";
import { BenchmarksPage } from "@/pages/BenchmarksPage";
import { CardPage } from "@/pages/CardPage";
import { HomePage } from "@/pages/HomePage";
import { IncidentDetailPage } from "@/pages/IncidentDetailPage";
import { IncidentsPage } from "@/pages/IncidentsPage";
import { MemoryPage } from "@/pages/MemoryPage";
import { ResultPage } from "@/pages/ResultPage";
import { type AnalysisViewData } from "@/pages/ResultsPage";
import { ReviewPage, type ReviewData } from "@/pages/ReviewPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { TryPage } from "@/pages/TryPage";
import { UploadPage } from "@/pages/UploadPage";
import type { WorkerRequest, WorkerResponse } from "@/workers/analyze.worker";

function isWorkerResponse(value: unknown): value is WorkerResponse {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    record["type"] === "SCRUB_RESULT" ||
    record["type"] === "ANALYZE_RESULT" ||
    record["type"] === "ERROR"
  );
}

function CrashCardShell() {
  const navigate = useNavigate();
  const workerRef = useRef<Worker | null>(null);
  const nextRequestIdRef = useRef(1);
  const pendingNavigatePathRef = useRef<string | null>(null);
  const pendingAutoAnalyzeRef = useRef(false);
  const lastAnalyzedTextRef = useRef<string>("");

  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  const [rawText, setRawText] = useState("");
  const [allowUnmasked, setAllowUnmasked] = useState<string[]>([]);
  const [manualMasks, setManualMasks] = useState<string[]>([]);
  const [reviewData, setReviewData] = useState<ReviewData | null>(null);
  const [analysisData, setAnalysisData] = useState<AnalysisViewData | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [workerError, setWorkerError] = useState<string | null>(null);

  useEffect(() => {
    applyTheme(theme);
    saveTheme(theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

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

      setIsBusy(false);
      if (msg.type === "ERROR") {
        setWorkerError(msg.message);
        pendingNavigatePathRef.current = null;
        pendingAutoAnalyzeRef.current = false;
        return;
      }

      setWorkerError(null);

      if (msg.type === "SCRUB_RESULT") {
        setReviewData({
          preprocessedText: msg.preprocessedText,
          truncatedLinesCount: msg.truncatedLinesCount,
          result: msg.result,
          matches: msg.matches,
          elapsedMs: msg.elapsedMs
        });
        if (pendingAutoAnalyzeRef.current && workerRef.current) {
          pendingAutoAnalyzeRef.current = false;
          const analyzeId = nextRequestIdRef.current++;
          lastAnalyzedTextRef.current = msg.result.text;
          pendingNavigatePathRef.current = "/results";
          setIsBusy(true);
          workerRef.current.postMessage({
            type: "ANALYZE",
            requestId: analyzeId,
            scrubbedText: msg.result.text,
            runScope: "last"
          } satisfies WorkerRequest);
          return;
        }
      } else if (msg.type === "ANALYZE_RESULT") {
        setAnalysisData({
          scrubbedText: lastAnalyzedTextRef.current,
          analysis: msg.analysis,
          runCount: msg.runCount,
          activeRunScope: msg.activeRunScope,
          runStartLine: msg.runStartLine,
          independentSecondaryTrigger: msg.independentSecondaryTrigger,
          elapsedMs: msg.elapsedMs
        });
      }

      const targetPath = pendingNavigatePathRef.current;
      if (targetPath) {
        pendingNavigatePathRef.current = null;
        navigate(targetPath);
      }
    };

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, [navigate]);

  const dispatchScrub = useCallback(
    (
      text: string,
      nextAllowUnmasked: string[],
      nextManualMasks: string[],
      navigateToReview: boolean
    ) => {
      if (!workerRef.current) return;
      const requestId = nextRequestIdRef.current++;
      pendingNavigatePathRef.current = navigateToReview ? "/review" : null;
      setIsBusy(true);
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

  const dispatchAnalyze = useCallback(
    (scrubbedText: string, runScope: "last" | "all", navigateToResults: boolean) => {
      if (!workerRef.current) return;
      const requestId = nextRequestIdRef.current++;
      lastAnalyzedTextRef.current = scrubbedText;
      pendingNavigatePathRef.current = navigateToResults ? "/results" : null;
      setIsBusy(true);
      setWorkerError(null);

      const request: WorkerRequest = {
        type: "ANALYZE",
        requestId,
        scrubbedText,
        runScope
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
    setAnalysisData(null);
    setWorkerError(null);
  }

  const handleScrubInPlace = useCallback(
    (textToScrub: string) => {
      dispatchScrub(textToScrub, allowUnmasked, manualMasks, false);
    },
    [dispatchScrub, allowUnmasked, manualMasks]
  );

  function handleOpenSample(sampleText: string): void {
    setRawText(sampleText);
    setAllowUnmasked([]);
    setManualMasks([]);
    setReviewData(null);
    setAnalysisData(null);
    setWorkerError(null);
    pendingAutoAnalyzeRef.current = true;
    dispatchScrub(sampleText, [], [], false);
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

  function handleAnalyzeScrubbed(scrubbedText: string): void {
    dispatchAnalyze(scrubbedText, "last", true);
  }

  function handleChangeRunScope(scope: "last" | "all"): void {
    if (!analysisData) return;
    dispatchAnalyze(analysisData.scrubbedText, scope, false);
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)] transition-colors">
        <header className="border-b border-[var(--border)] bg-[var(--card)]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <Link to="/" className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="h-5 w-5 text-[var(--accent)]" />
              <span>CrashCard</span>
            </Link>

            <div className="flex items-center gap-4">
              <nav
                aria-label="Primary"
                className="flex flex-wrap items-center gap-4 text-xs font-medium text-[var(--muted-foreground)]"
              >
                <Link to="/" className="hover:text-[var(--foreground)]">
                  Home
                </Link>
                <Link to="/try" className="hover:text-[var(--foreground)]">
                  Try
                </Link>
                <Link to="/incidents" className="hover:text-[var(--foreground)]">
                  Incidents
                </Link>
                <Link to="/upload" className="hover:text-[var(--foreground)]">
                  Upload
                </Link>
                <Link to="/results" className="hover:text-[var(--foreground)]">
                  Results
                </Link>
                <Link to="/memory" className="hover:text-[var(--foreground)]">
                  Fix Memory
                </Link>
                <Link to="/settings" className="hover:text-[var(--foreground)]">
                  Settings
                </Link>
                <Link to="/benchmarks" className="hover:text-[var(--foreground)]">
                  Benchmarks
                </Link>
                <Link to="/about" className="hover:text-[var(--foreground)]">
                  About
                </Link>
              </nav>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <Routes>
            <Route
              path="/"
              element={<HomePage isBusy={isBusy} onOpenSample={handleOpenSample} />}
            />
            <Route
              path="/try"
              element={
                <TryPage
                  rawText={rawText}
                  reviewData={reviewData}
                  allowUnmasked={allowUnmasked}
                  manualMasks={manualMasks}
                  isBusy={isBusy}
                  workerError={workerError}
                  onChangeRawText={handleChangeRawText}
                  onScrubInPlace={handleScrubInPlace}
                  onToggleUnmaskValue={handleToggleUnmaskValue}
                  onAddManualMask={handleAddManualMask}
                  onRemoveManualMask={handleRemoveManualMask}
                  onAnalyzeScrubbed={handleAnalyzeScrubbed}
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
                  isBusy={isBusy}
                  onToggleUnmaskValue={handleToggleUnmaskValue}
                  onAddManualMask={handleAddManualMask}
                  onRemoveManualMask={handleRemoveManualMask}
                  onAnalyzeScrubbed={handleAnalyzeScrubbed}
                />
              }
            />
            <Route
              path="/results"
              element={
                <ResultPage
                  analysisData={analysisData}
                  redactionCounts={reviewData?.result.counts ?? {}}
                  isBusy={isBusy}
                  onChangeRunScope={handleChangeRunScope}
                />
              }
            />
            <Route path="/c/:id" element={<CardPage />} />
            <Route path="/incidents" element={<IncidentsPage />} />
            <Route path="/incidents/:id" element={<IncidentDetailPage />} />
            <Route path="/upload" element={<UploadPage />} />
            <Route path="/memory" element={<MemoryPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/benchmarks" element={<BenchmarksPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/privacy" element={<AboutPage />} />
            <Route
              path="*"
              element={<HomePage isBusy={isBusy} onOpenSample={handleOpenSample} />}
            />
          </Routes>
        </main>
      </div>
    </ThemeContext.Provider>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <CrashCardShell />
    </BrowserRouter>
  );
}
