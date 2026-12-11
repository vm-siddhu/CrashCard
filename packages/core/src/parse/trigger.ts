import {
  CASCADE_WINDOW_LINES,
  CASCADE_WINDOW_MS,
  CLOSE_TIE_SCORE_RATIO,
  CONTEXT_RADIUS_LINES,
  INDEPENDENT_TRIGGER_GAP_LINES,
  INDEPENDENT_TRIGGER_GAP_MS,
  MAX_TRIGGER_CANDIDATES,
  TRIGGER_WEIGHTS
} from "../constants.js";
import type { Confidence, TriggerCandidate } from "../types.js";
import type { PatternCluster } from "./cluster.js";
import type { IndexedLine } from "./normalize.js";

export interface TriggerDetectionResult {
  hasFailure: boolean;
  ruleConfidence: Confidence;
  trigger: TriggerCandidate | null;
  runnerUp: TriggerCandidate | null;
  independentSecondaryTrigger: TriggerCandidate | null;
  candidates: TriggerCandidate[];
}

function buildContextLines(
  allLines: readonly IndexedLine[],
  centerLineNumber: number
): { lineNumber: number; text: string }[] {
  const startLine = centerLineNumber - CONTEXT_RADIUS_LINES;
  const endLine = centerLineNumber + CONTEXT_RADIUS_LINES;
  return allLines
    .filter((line) => line.lineNumber >= startLine && line.lineNumber <= endLine)
    .map((line) => ({ lineNumber: line.lineNumber, text: line.text }));
}

function isWithinCascadeWindow(
  anchor: PatternCluster,
  other: PatternCluster,
  useLineOrderFallback: boolean
): boolean {
  if (other.summary.firstLine <= anchor.summary.firstLine) return false;
  if (
    !useLineOrderFallback &&
    anchor.summary.firstTimestamp !== undefined &&
    other.summary.firstTimestamp !== undefined
  ) {
    const deltaMs = other.summary.firstTimestamp - anchor.summary.firstTimestamp;
    return deltaMs >= 0 && deltaMs <= CASCADE_WINDOW_MS;
  }
  return other.summary.firstLine - anchor.summary.firstLine <= CASCADE_WINDOW_LINES;
}

export function detectTriggers(
  clusters: readonly PatternCluster[],
  activeLines: readonly IndexedLine[],
  allLines: readonly IndexedLine[],
  usedLineOrderFallback: boolean,
  truncatedStartNotice: boolean
): TriggerDetectionResult {
  const failureOrStrongWarn = clusters.filter(
    (c) =>
      c.summary.severity === "FATAL" ||
      c.summary.severity === "ERROR" ||
      (c.summary.severity === "WARN" && c.hasStrongWarning)
  );

  // Only count real failures (FATAL/ERROR) for hasFailure; warnings-only logs report "No failure found".
  const hasRealFailure = clusters.some(
    (c) => (c.summary.severity === "FATAL" || c.summary.severity === "ERROR") && !c.isBenignNoise
  );

  if (!hasRealFailure || failureOrStrongWarn.length === 0) {
    return {
      hasFailure: false,
      ruleConfidence: "low",
      trigger: null,
      runnerUp: null,
      independentSecondaryTrigger: null,
      candidates: []
    };
  }

  const firstActiveLine = activeLines[0]?.lineNumber ?? 1;
  const lastActiveLine = activeLines[activeLines.length - 1]?.lineNumber ?? firstActiveLine;
  const lineSpan = Math.max(1, lastActiveLine - firstActiveLine);

  const earliestErrorLine = Math.min(
    ...failureOrStrongWarn
      .filter((c) => !c.isBenignNoise && (c.summary.severity === "FATAL" || c.summary.severity === "ERROR"))
      .map((c) => c.summary.firstLine)
  );

  const scored: { cluster: PatternCluster; score: number; burstCount: number }[] =
    failureOrStrongWarn.map((cluster) => {
      let score = 0;

      if (cluster.summary.severity === "FATAL") {
        score += TRIGGER_WEIGHTS.FATAL_BASE;
      } else if (cluster.summary.severity === "ERROR") {
        score += TRIGGER_WEIGHTS.ERROR_BASE;
      } else {
        score += TRIGGER_WEIGHTS.EARLY_WARN_BASE;
      }

      // Earlier appearance within the active run gets a higher score.
      const relativePosition = Math.min(
        1,
        Math.max(0, (cluster.summary.firstLine - firstActiveLine) / lineSpan)
      );
      score += Math.round((1 - relativePosition) * TRIGGER_WEIGHTS.EARLY_POSITION_BONUS);

      // Count distinct downstream error/fatal patterns within the cascade window.
      const burstCount = failureOrStrongWarn.filter(
        (other) =>
          other.summary.id !== cluster.summary.id &&
          !other.isBenignNoise &&
          (other.summary.severity === "ERROR" || other.summary.severity === "FATAL") &&
          isWithinCascadeWindow(cluster, other, usedLineOrderFallback)
      ).length;

      score += Math.min(
        TRIGGER_WEIGHTS.CASCADE_BURST_MAX_BONUS,
        burstCount * TRIGGER_WEIGHTS.CASCADE_BURST_PER_PATTERN
      );

      if (cluster.knownErrorId) {
        score += TRIGGER_WEIGHTS.KNOWN_ERROR_BONUS;
      }
      if (cluster.isRootCauseLikely) {
        score += TRIGGER_WEIGHTS.ROOT_CAUSE_CLASS_BONUS;
      }
      if (cluster.isGenericSymptom) {
        score += TRIGGER_WEIGHTS.GENERIC_SYMPTOM_PENALTY;
      }
      if (cluster.isBenignNoise) {
        score += TRIGGER_WEIGHTS.BENIGN_NOISE_PENALTY;
      }
      if (cluster.summary.firstLine > earliestErrorLine && cluster.summary.count >= 4) {
        score += TRIGGER_WEIGHTS.POST_ERROR_REPEAT_PENALTY;
      }

      return { cluster, score, burstCount };
    });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.cluster.summary.firstLine - b.cluster.summary.firstLine;
  });

  const toCandidate = (
    item: { cluster: PatternCluster; score: number },
    idx: number
  ): TriggerCandidate => ({
    id: `trig-${idx + 1}`,
    pattern: item.cluster.summary,
    score: item.score,
    knownErrorId: item.cluster.knownErrorId,
    contextLines: buildContextLines(allLines, item.cluster.summary.firstLine)
  });

  const topItems = scored.slice(0, MAX_TRIGGER_CANDIDATES);
  const candidates = topItems.map((item, idx) => toCandidate(item, idx));
  const trigger = candidates[0] ?? null;
  const runnerUp = candidates[1] ?? null;

  // Detect up to 2 independent triggers if another distinct root-cause appears far outside the cascade window.
  let independentSecondaryTrigger: TriggerCandidate | null = null;
  if (trigger) {
    const primaryCluster = topItems[0]?.cluster;
    const secondaryItem = scored.slice(1).find((item) => {
      if (item.cluster.isBenignNoise || item.cluster.isGenericSymptom) return false;
      if (!primaryCluster) return false;
      const lineGap = Math.abs(item.cluster.summary.firstLine - primaryCluster.summary.firstLine);
      if (
        !usedLineOrderFallback &&
        item.cluster.summary.firstTimestamp !== undefined &&
        primaryCluster.summary.firstTimestamp !== undefined
      ) {
        const msGap = Math.abs(
          item.cluster.summary.firstTimestamp - primaryCluster.summary.firstTimestamp
        );
        return msGap >= INDEPENDENT_TRIGGER_GAP_MS && lineGap >= 15;
      }
      return lineGap >= INDEPENDENT_TRIGGER_GAP_LINES;
    });
    if (secondaryItem) {
      independentSecondaryTrigger = toCandidate(secondaryItem, 99);
    }
  }

  let ruleConfidence: Confidence = "medium";
  const topScored = topItems[0];
  // A runner-up that appears after the top candidate and inside its cascade window is already
  // reported as a cascade symptom (see cascade.ts), so it must not also count as a rival cause.
  // Only candidates that are earlier than, or outside the cascade window of, the top one can
  // make the result ambiguous.
  const rival =
    topScored === undefined
      ? undefined
      : topItems
          .slice(1)
          .find(
            (item) =>
              !isWithinCascadeWindow(topScored.cluster, item.cluster, usedLineOrderFallback)
          );
  const isCloseTie =
    topScored !== undefined &&
    rival !== undefined &&
    topScored.score > 0 &&
    rival.score >= topScored.score * CLOSE_TIE_SCORE_RATIO;

  if (usedLineOrderFallback || truncatedStartNotice || isCloseTie) {
    ruleConfidence = "low";
  } else if (
    topScored &&
    (topScored.cluster.knownErrorId !== undefined || topScored.cluster.isRootCauseLikely) &&
    (topScored.burstCount > 0 || topScored.cluster.summary.firstLine === earliestErrorLine)
  ) {
    ruleConfidence = "high";
  }

  return {
    hasFailure: true,
    ruleConfidence,
    trigger,
    runnerUp,
    independentSecondaryTrigger,
    candidates
  };
}
