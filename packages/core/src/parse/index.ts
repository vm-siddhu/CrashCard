import { MAX_TOP_PATTERNS } from "../constants.js";
import type { AnalysisResult, TriggerCandidate } from "../types.js";
import { buildCascadeGroups } from "./cascade.js";
import { clusterEvents } from "./cluster.js";
import { parseStructuredLines } from "./formats.js";
import { groupLinesIntoEvents } from "./grouping.js";
import { normalizeLinesForAnalysis } from "./normalize.js";
import { shouldUseLineOrderFallback } from "./timestamps.js";
import { detectTriggers } from "./trigger.js";
import { buildTimeline } from "./timeline.js";

export interface AnalyzeOptions {
  runScope?: "last" | "all";
}

export interface AnalyzeLogMetaOutput {
  result: AnalysisResult;
  runCount: number;
  activeRunScope: "last" | "all";
  runStartLine: number;
  independentSecondaryTrigger: TriggerCandidate | null;
}

export function analyzeLogWithMeta(
  scrubbedText: string,
  options: AnalyzeOptions = {}
): AnalyzeLogMetaOutput {
  const normalized = normalizeLinesForAnalysis(scrubbedText, options.runScope ?? "last");
  const parsedLines = parseStructuredLines(normalized.activeLines);
  const events = groupLinesIntoEvents(parsedLines);
  const usedLineOrderFallback = shouldUseLineOrderFallback(events.map((e) => e.timestamp));
  const clusters = clusterEvents(events);

  const triggerOutcome = detectTriggers(
    clusters,
    normalized.activeLines,
    normalized.allLines,
    usedLineOrderFallback,
    normalized.truncatedStartNotice
  );

  const cascade = buildCascadeGroups(
    clusters,
    triggerOutcome.trigger,
    usedLineOrderFallback
  );

  const timeline = buildTimeline(
    events,
    normalized.activeLines,
    triggerOutcome.trigger,
    usedLineOrderFallback
  );

  const topPatterns = [...clusters]
    .filter((c) => c.summary.severity !== "INFO")
    .sort((a, b) => {
      if (b.summary.count !== a.summary.count) return b.summary.count - a.summary.count;
      return a.summary.firstLine - b.summary.firstLine;
    })
    .slice(0, MAX_TOP_PATTERNS)
    .map((c) => c.summary);

  const result: AnalysisResult = {
    hasFailure: triggerOutcome.hasFailure,
    truncatedStartNotice: normalized.truncatedStartNotice,
    usedLineOrderFallback,
    toolHint: normalized.toolHint,
    ruleConfidence: triggerOutcome.ruleConfidence,
    trigger: triggerOutcome.trigger,
    runnerUp: triggerOutcome.runnerUp,
    candidates: triggerOutcome.candidates,
    cascadeGroups: cascade.cascadeGroups,
    cascadeTotalEvents: cascade.cascadeTotalEvents,
    timeline,
    topPatterns
  };

  return {
    result,
    runCount: normalized.runCount,
    activeRunScope: normalized.activeRunScope,
    runStartLine: normalized.runStartLine,
    independentSecondaryTrigger: triggerOutcome.independentSecondaryTrigger
  };
}

export function analyzeLog(scrubbedText: string, options: AnalyzeOptions = {}): AnalysisResult {
  return analyzeLogWithMeta(scrubbedText, options).result;
}
