import type { PatternSummary } from "../types.js";
import type { LogEvent } from "./grouping.js";
import { buildEventSignatureInfo } from "./signature.js";

export interface PatternCluster {
  summary: PatternSummary;
  events: LogEvent[];
  knownErrorId?: string;
  isRootCauseLikely: boolean;
  hasStrongWarning: boolean;
  isBenignNoise: boolean;
  isGenericSymptom: boolean;
}

export function clusterEvents(events: readonly LogEvent[]): PatternCluster[] {
  const clusterMap = new Map<string, PatternCluster>();

  for (const event of events) {
    const info = buildEventSignatureInfo(event);
    const key = `${event.severity}\u0000${info.signature}`;
    const existing = clusterMap.get(key);

    if (existing) {
      existing.summary.count += 1;
      existing.summary.lastLine = event.lastLine;
      if (
        existing.summary.lineNumbers &&
        existing.summary.lineNumbers.length < 50 &&
        !existing.summary.lineNumbers.includes(event.firstLine)
      ) {
        existing.summary.lineNumbers.push(event.firstLine);
      }
      if (existing.summary.firstTimestamp === undefined && event.timestamp !== undefined) {
        existing.summary.firstTimestamp = event.timestamp;
      }
      existing.events.push(event);
      existing.hasStrongWarning ||= event.isStrongWarning;
      existing.isBenignNoise &&= event.isBenignNoise;
      existing.isGenericSymptom &&= event.isGenericSymptom;
    } else {
      const id = `pat-${clusterMap.size + 1}`;
      clusterMap.set(key, {
        summary: {
          id,
          signature: info.signature,
          classKey: info.classKey,
          severity: event.severity,
          count: 1,
          firstLine: event.firstLine,
          lastLine: event.lastLine,
          lineNumbers: [event.firstLine],
          firstTimestamp: event.timestamp,
          sample: event.headline.slice(0, 260)
        },
        events: [event],
        knownErrorId: info.knownErrorId,
        isRootCauseLikely: info.isRootCauseLikely,
        hasStrongWarning: event.isStrongWarning,
        isBenignNoise: event.isBenignNoise,
        isGenericSymptom: event.isGenericSymptom
      });
    }
  }

  return Array.from(clusterMap.values());
}
