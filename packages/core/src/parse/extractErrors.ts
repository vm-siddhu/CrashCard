import { computeTriggerFingerprint } from "../fingerprint.js";
import { scrub } from "../scrub/index.js";
import type { Severity } from "../types.js";
import { clusterEvents } from "./cluster.js";
import { parseStructuredLines } from "./formats.js";
import { groupLinesIntoEvents } from "./grouping.js";
import { normalizeLinesForAnalysis } from "./normalize.js";

export interface ExtractedUploadErrorGroup {
  exactKey: string;
  classKey: string | null;
  severity: Severity;
  count: number;
  headline: string;
  contextText: string;
  firstTimestamp?: string;
}

const CONTEXT_RADIUS_LINES = 5;
const MAX_GROUP_CONTEXT_CHARS = 8000;

export async function extractErrorGroups(
  scrubbedText: string
): Promise<ExtractedUploadErrorGroup[]> {
  const normalized = normalizeLinesForAnalysis(scrubbedText, "all");
  const parsed = parseStructuredLines(normalized.activeLines);
  const events = groupLinesIntoEvents(parsed);
  const errorEvents = events.filter(
    (ev) =>
      (ev.severity === "FATAL" || ev.severity === "ERROR" || ev.isStrongWarning) &&
      !ev.isBenignNoise
  );

  if (errorEvents.length === 0) {
    return [];
  }

  const clusters = clusterEvents(errorEvents);
  const groups: ExtractedUploadErrorGroup[] = [];

  for (const cluster of clusters) {
    const first = cluster.events[0];
    if (!first) continue;

    const startIdx = Math.max(0, first.firstLine - 1 - CONTEXT_RADIUS_LINES);
    const endIdx = Math.min(normalized.activeLines.length, first.lastLine + CONTEXT_RADIUS_LINES);
    const rawContext = normalized.activeLines
      .slice(startIdx, endIdx)
      .map((line) => line.text)
      .join("\n")
      .slice(0, MAX_GROUP_CONTEXT_CHARS);

    const safeHeadline = scrub(first.headline).text.slice(0, 1000);
    const safeContext = scrub(rawContext).text;
    const fp = await computeTriggerFingerprint({
      sample: safeHeadline,
      signature: cluster.summary.signature,
      classKey: cluster.summary.classKey
    });

    groups.push({
      exactKey: fp.exactKey,
      classKey: fp.classKey,
      severity: cluster.summary.severity,
      count: cluster.summary.count,
      headline: safeHeadline,
      contextText: safeContext,
      firstTimestamp:
        cluster.summary.firstTimestamp !== undefined
          ? new Date(cluster.summary.firstTimestamp).toISOString()
          : undefined
    });
  }

  return groups;
}
