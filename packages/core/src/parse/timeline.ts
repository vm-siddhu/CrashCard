import {
  CASCADE_WINDOW_LINES,
  CASCADE_WINDOW_MS,
  TIMELINE_TARGET_BUCKETS
} from "../constants.js";
import type { TimelineBucket, TriggerCandidate } from "../types.js";
import type { LogEvent } from "./grouping.js";
import type { IndexedLine } from "./normalize.js";

function formatClockTime(timestampMs: number): string {
  const d = new Date(timestampMs);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  const ss = String(d.getUTCSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function buildTimeline(
  events: readonly LogEvent[],
  activeLines: readonly IndexedLine[],
  trigger: TriggerCandidate | null,
  usedLineOrderFallback: boolean
): TimelineBucket[] {
  if (activeLines.length === 0) return [];

  if (!usedLineOrderFallback) {
    const timedEvents = events.filter(
      (evt): evt is LogEvent & { timestamp: number } => evt.timestamp !== undefined
    );

    if (timedEvents.length >= 2) {
      const minTs = Math.min(...timedEvents.map((e) => e.timestamp));
      const maxTs = Math.max(...timedEvents.map((e) => e.timestamp));
      // Align bucket boundaries to whole UTC seconds so 18:10:02.004Z lands in "18:10:02".
      const originMs = Math.floor(minTs / 1_000) * 1_000;
      const spanMs = Math.max(1_000, maxTs - originMs);
      const bucketCount = Math.min(
        TIMELINE_TARGET_BUCKETS,
        Math.max(5, Math.ceil((spanMs + 1) / 1_000))
      );
      const rawBucketSizeMs = Math.max(1_000, Math.ceil((spanMs + 1) / bucketCount));
      const bucketSizeMs = Math.ceil(rawBucketSizeMs / 1_000) * 1_000;
      const actualBucketCount = Math.max(
        5,
        Math.min(TIMELINE_TARGET_BUCKETS, Math.ceil((spanMs + 1) / bucketSizeMs) + 1)
      );

      const buckets: TimelineBucket[] = Array.from({ length: actualBucketCount }, (_, idx) => {
        const startMs = originMs + idx * bucketSizeMs;
        const endMs = startMs + bucketSizeMs;
        const trigTs = trigger?.pattern.firstTimestamp;
        const isTriggerBucket =
          trigTs !== undefined && trigTs >= startMs && trigTs < endMs;
        const inCascadeWindow =
          trigTs !== undefined &&
          endMs > trigTs &&
          startMs <= trigTs + CASCADE_WINDOW_MS;

        return {
          label: formatClockTime(startMs),
          errorCount: 0,
          warnCount: 0,
          isTriggerBucket,
          inCascadeWindow
        };
      });

      for (const evt of timedEvents) {
        const idx = Math.min(
          actualBucketCount - 1,
          Math.max(0, Math.floor((evt.timestamp - originMs) / bucketSizeMs))
        );
        const bucket = buckets[idx];
        if (!bucket) continue;
        if (evt.severity === "ERROR" || evt.severity === "FATAL") {
          bucket.errorCount += 1;
        } else if (evt.severity === "WARN") {
          bucket.warnCount += 1;
        }
      }

      return buckets;
    }
  }

  // Line-number fallback when timestamps are missing or unreliable
  const firstLine = activeLines[0]?.lineNumber ?? 1;
  const lastLine = activeLines[activeLines.length - 1]?.lineNumber ?? firstLine;
  const totalLines = Math.max(1, lastLine - firstLine + 1);
  const bucketCount = Math.min(TIMELINE_TARGET_BUCKETS, Math.max(1, totalLines));
  const linesPerBucket = Math.max(1, Math.ceil(totalLines / bucketCount));
  const trigLine = trigger?.pattern.firstLine;

  const buckets: TimelineBucket[] = Array.from({ length: bucketCount }, (_, idx) => {
    const startLine = firstLine + idx * linesPerBucket;
    const endLine = Math.min(lastLine, startLine + linesPerBucket - 1);
    const isTriggerBucket =
      trigLine !== undefined && trigLine >= startLine && trigLine <= endLine;
    const inCascadeWindow =
      trigLine !== undefined &&
      endLine >= trigLine &&
      startLine <= trigLine + CASCADE_WINDOW_LINES;

    return {
      label: startLine === endLine ? `L${startLine}` : `L${startLine}-${endLine}`,
      errorCount: 0,
      warnCount: 0,
      isTriggerBucket,
      inCascadeWindow
    };
  });

  for (const evt of events) {
    const idx = Math.min(
      bucketCount - 1,
      Math.max(0, Math.floor((evt.firstLine - firstLine) / linesPerBucket))
    );
    const bucket = buckets[idx];
    if (!bucket) continue;
    if (evt.severity === "ERROR" || evt.severity === "FATAL") {
      bucket.errorCount += 1;
    } else if (evt.severity === "WARN") {
      bucket.warnCount += 1;
    }
  }

  return buckets;
}
