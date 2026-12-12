import { Moon, ShieldCheck, Sun } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { computeDisabledCategories } from "@/components/PrivacyShieldPopover";
import { ToastProvider } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { ThemeContext, applyTheme, getInitialTheme, saveTheme, type ThemeMode } from "@/lib/theme";
import { WorkspaceProvider } from "@/lib/workspaceContext";
import { AboutPage } from "@/pages/AboutPage";
import { AlertsPage } from "@/pages/AlertsPage";
import { BenchmarksPage } from "@/pages/BenchmarksPage";
import { CardPage } from "@/pages/CardPage";
import { HomePage } from "@/pages/HomePage";
import { IncidentDetailPage } from "@/pages/IncidentDetailPage";
import { IncidentsPage } from "@/pages/IncidentsPage";
import { MemoryPage } from "@/pages/MemoryPage";
import { OverviewPage } from "@/pages/OverviewPage";
import { type AnalysisViewData } from "@/pages/ResultsPage";
import { type ReviewData } from "@/pages/ReviewPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { TriagePage } from "@/pages/TriagePage";
import type { WorkerRequest, WorkerResponse } from "@/workers/analyze.worker";

function isWorkerResponse(value: unknown): value is WorkerResponse {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return record["type"] === "SCRUB_RESULT" || record["type"] === "ANALYZE_RESULT" || record["type"] === "ERROR";
}

function CrashCardShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const workerRef = useRef<Worker | null>(null);
  const nextRequestIdRef = useRef(1);
  const pendingNavigatePathRef = useRef<string | null>(null);
  const pendingAutoAnalyzeRef = useRef(false);
  const lastAnalyzedTextRef = useRef<string>("");

  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  const [rawText, setRawText] = useState("");
  const [allowUnmasked, setAllowUnmasked] = useState<string[]>([]);
  const [manualMasks, setManualMasks] = useState<string[]>([]);
  const [privacyRules, setPrivacyRules] = useState<Record<string, boolean>>({
    apiKeys: true,
    dbUrls: true,
    emails: true,
    ips: true,
    users: true
  });
  const [reviewData, setReviewData] = useState<ReviewData | null>(null);
  const [analysisData, setAnalysisData] = useState<AnalysisViewData | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [workerError, setWorkerError] = useState<string | null>(null);

  const disabledCategories = useMemo(() => computeDisabledCategories(privacyRules), [privacyRules]);

  useEffect(() => { applyTheme(theme); saveTheme(theme); }, [theme]);
  const toggleTheme = useCallback(() => setTheme((prev) => (prev === "dark" ? "light" : "dark")), []);

  useEffect(() => {
    const worker = new Worker(new URL("./workers/analyze.worker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<unknown>) => {
      if (!isWorkerResponse(event.data)) return;
      const msg = event.data;
      if (msg.requestId !== nextRequestIdRef.current - 1 && msg.requestId !== -1) return;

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
          pendingNavigatePathRef.current = "/triage";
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

    return () => { worker.terminate(); workerRef.current = null; };
  }, [navigate]);

  const dispatchScrub = useCallback((
    text: string,
    nextAllow: string[],
    nextManual: string[],
    nextDisabled: string[]
  ) => {
    if (!workerRef.current) return;
    const requestId = nextRequestIdRef.current++;
    setIsBusy(true);
    setWorkerError(null);
    workerRef.current.postMessage({
      type: "SCRUB",
      requestId,
      rawText: text,
      allowUnmasked: nextAllow,
      manualMasks: nextManual,
      disabledCategories: nextDisabled
    } satisfies WorkerRequest);
  }, []);

  const dispatchAnalyze = useCallback((scrubbedText: string, runScope: "last" | "all") => {
    if (!workerRef.current) return;
    const requestId = nextRequestIdRef.current++;
    lastAnalyzedTextRef.current = scrubbedText;
    pendingNavigatePathRef.current = "/triage";
    setIsBusy(true);
    setWorkerError(null);
    workerRef.current.postMessage({
      type: "ANALYZE",
      requestId,
      scrubbedText,
      runScope
    } satisfies WorkerRequest);
  }, []);

  const handleChangeRawText = useCallback((nextText: string) => {
    setRawText(nextText);
    setAllowUnmasked([]);
    setReviewData(null);
    setAnalysisData(null);
    setWorkerError(null);
  }, []);

  const handleScrubInPlace = useCallback((textToScrub: string) => {
    dispatchScrub(textToScrub, allowUnmasked, manualMasks, disabledCategories);
  }, [dispatchScrub, allowUnmasked, manualMasks, disabledCategories]);

  const handleOpenSample = useCallback((sampleText: string) => {
    setRawText(sampleText);
    setAllowUnmasked([]);
    setReviewData(null);
    setAnalysisData(null);
    setWorkerError(null);
    pendingAutoAnalyzeRef.current = true;
    dispatchScrub(sampleText, [], manualMasks, disabledCategories);
  }, [dispatchScrub, manualMasks, disabledCategories]);

  function handleToggleUnmaskValue(rawValue: string): void {
    const nextAllow = allowUnmasked.includes(rawValue)
      ? allowUnmasked.filter((item) => item !== rawValue)
      : [...allowUnmasked, rawValue];
    setAllowUnmasked(nextAllow);
    dispatchScrub(rawText, nextAllow, manualMasks, disabledCategories);
  }

  function handleAddManualMask(needle: string): void {
    const nextAllow = allowUnmasked.filter((item) => item !== needle);
    const nextManual = manualMasks.includes(needle) ? manualMasks : [...manualMasks, needle];
    setAllowUnmasked(nextAllow);
    setManualMasks(nextManual);
    if (rawText.trim()) {
      pendingAutoAnalyzeRef.current = Boolean(analysisData);
      dispatchScrub(rawText, nextAllow, nextManual, disabledCategories);
    }
  }

  function handleRemoveManualMask(needle: string): void {
    const nextManual = manualMasks.filter((item) => item !== needle);
    setManualMasks(nextManual);
    if (rawText.trim()) {
      pendingAutoAnalyzeRef.current = Boolean(analysisData);
      dispatchScrub(rawText, allowUnmasked, nextManual, disabledCategories);
    }
  }

  function handleTogglePrivacyRule(groupId: string): void {
    const nextFlags = { ...privacyRules, [groupId]: privacyRules[groupId] === false };
    const nextDisabled = computeDisabledCategories(nextFlags);
    setPrivacyRules(nextFlags);
    if (rawText.trim()) {
      pendingAutoAnalyzeRef.current = Boolean(analysisData);
      dispatchScrub(rawText, allowUnmasked, manualMasks, nextDisabled);
    }
  }

  const isLanding = location.pathname === "/";
  const isPublicCard = location.pathname.startsWith("/c/");

  const appRoutes = (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route
        path="/triage"
        element={
          <TriagePage
            rawText={rawText}
            reviewData={reviewData}
            analysisData={analysisData}
            allowUnmasked={allowUnmasked}
            manualMasks={manualMasks}
            isBusy={isBusy}
            workerError={workerError}
            onChangeRawText={handleChangeRawText}
            onScrubInPlace={handleScrubInPlace}
            onOpenSample={handleOpenSample}
            onToggleUnmaskValue={handleToggleUnmaskValue}
            onAddManualMask={handleAddManualMask}
            onRemoveManualMask={handleRemoveManualMask}
            onAnalyzeScrubbed={(scrubbedText: string) => dispatchAnalyze(scrubbedText, "last")}
            onChangeRunScope={(scope: "last" | "all") => analysisData && dispatchAnalyze(analysisData.scrubbedText, scope)}
            onResetAnalysis={() => setAnalysisData(null)}
          />
        }
      />
      <Route path="/analyze" element={<Navigate to="/triage" replace />} />
      <Route path="/try" element={<Navigate to="/triage" replace />} />
      <Route path="/upload" element={<Navigate to="/triage?mode=upload" replace />} />
      <Route path="/results" element={<Navigate to="/triage" replace />} />
      <Route path="/review" element={<Navigate to="/triage" replace />} />
      <Route path="/incidents" element={<IncidentsPage />} />
      <Route path="/incidents/:id" element={<IncidentDetailPage />} />
      <Route path="/overview" element={<OverviewPage />} />
      <Route path="/alerts" element={<AlertsPage />} />
      <Route path="/memory" element={<MemoryPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/benchmarks" element={<BenchmarksPage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/privacy" element={<AboutPage />} />
      <Route path="/c/:id" element={<CardPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      <ToastProvider>
        <WorkspaceProvider>
          {isLanding || isPublicCard ? (
            <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
              <header className="border-b border-[var(--border)] bg-[var(--card)]">
                <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
                  <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
                    <ShieldCheck className="h-5 w-5 text-[var(--accent)]" />
                    <span>CrashCard</span>
                  </Link>
                  <div className="flex items-center gap-2.5">
                    <Link to="/triage">
                      <Button type="button" size="sm" variant="outline">Open Workbench</Button>
                    </Link>
                    <button
                      type="button"
                      onClick={toggleTheme}
                      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] hover:bg-[var(--muted)]"
                    >
                      {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </header>
              <main className={isPublicCard ? "mx-auto max-w-5xl px-4 py-6 sm:px-6" : ""}>
                {appRoutes}
              </main>
            </div>
          ) : (
            <AppShell
              theme={theme}
              onToggleTheme={toggleTheme}
              privacyShield={{
                ruleFlags: privacyRules,
                customWords: manualMasks,
                onToggleRule: handleTogglePrivacyRule,
                onAddCustomWord: handleAddManualMask,
                onRemoveCustomWord: handleRemoveManualMask
              }}
            >
              {appRoutes}
            </AppShell>
          )}
        </WorkspaceProvider>
      </ToastProvider>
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
