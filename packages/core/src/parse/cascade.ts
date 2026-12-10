import { CASCADE_WINDOW_LINES, CASCADE_WINDOW_MS } from "../constants.js";
import type { PatternSummary, TriggerCandidate } from "../types.js";
import type { PatternCluster } from "./cluster.js";

export interface CascadeSummary {
  cascadeGroups: PatternSummary[];
  cascadeTotalEvents: number;
}

export function buildCascadeGroups(
  clusters: readonly PatternCluster[],
  trigger: TriggerCandidate | null,
  usedLineOrderFallback: boolean
): CascadeSummary {
  if (!trigger) {
    return { cascadeGroups: [], cascadeTotalEvents: 0 };
  }

  const triggerFirstLine = trigger.pattern.firstLine;
  const triggerTs = trigger.pattern.firstTimestamp;

  const cascadeClusters = clusters.filter((cluster) => {
    if (cluster.summary.id === trigger.pattern.id) return false;
    if (cluster.isBenignNoise) return false;
    if (
      cluster.summary.severity !== "FATAL" &&
      cluster.summary.severity !== "ERROR" &&
      !cluster.hasStrongWarning
    ) {
      return false;
    }

    if (cluster.summary.firstLine <= triggerFirstLine) return false;

    if (!usedLineOrderFallback && triggerTs !== undefined && cluster.summary.firstTimestamp !== undefined) {
      const deltaMs = cluster.summary.firstTimestamp - triggerTs;
      return deltaMs >= 0 && deltaMs <= CASCADE_WINDOW_MS;
    }

    return cluster.summary.firstLine - triggerFirstLine <= CASCADE_WINDOW_LINES;
  });

  cascadeClusters.sort((a, b) => a.summary.firstLine - b.summary.firstLine);

  const cascadeGroups = cascadeClusters.map((c) => c.summary);
  const cascadeTotalEvents = cascadeGroups.reduce((sum, item) => sum + item.count, 0);

  return {
    cascadeGroups,
    cascadeTotalEvents
  };
}
