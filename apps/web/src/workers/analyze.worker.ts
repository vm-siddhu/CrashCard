import {
  analyzeLogWithMeta,
  preprocessInput,
  scrubWithDetails,
  type AnalysisResult,
  type DetailedRedactionMatch,
  type ScrubResult,
  type TriggerCandidate
} from "@crashcard/core";

export type WorkerRequest =
  | {
      type: "SCRUB";
      requestId: number;
      rawText: string;
      allowUnmasked: string[];
      manualMasks: string[];
      disabledCategories?: string[];
    }
  | {
      type: "ANALYZE";
      requestId: number;
      scrubbedText: string;
      runScope: "last" | "all";
    };

export type WorkerResponse =
  | {
      type: "SCRUB_RESULT";
      requestId: number;
      preprocessedText: string;
      truncatedLinesCount: number;
      result: ScrubResult;
      matches: DetailedRedactionMatch[];
      elapsedMs: number;
    }
  | {
      type: "ANALYZE_RESULT";
      requestId: number;
      analysis: AnalysisResult;
      runCount: number;
      activeRunScope: "last" | "all";
      runStartLine: number;
      independentSecondaryTrigger: TriggerCandidate | null;
      elapsedMs: number;
    }
  | {
      type: "ERROR";
      requestId: number;
      message: string;
    };

interface WorkerScope {
  onmessage: ((event: MessageEvent<unknown>) => void) | null;
  postMessage: (message: WorkerResponse) => void;
}

const workerScope = globalThis as unknown as WorkerScope;

function isValidWorkerRequest(value: unknown): value is WorkerRequest {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (typeof record["requestId"] !== "number") return false;

  if (record["type"] === "SCRUB") {
    return (
      typeof record["rawText"] === "string" &&
      Array.isArray(record["allowUnmasked"]) &&
      Array.isArray(record["manualMasks"])
    );
  }

  if (record["type"] === "ANALYZE") {
    return (
      typeof record["scrubbedText"] === "string" &&
      (record["runScope"] === "last" || record["runScope"] === "all")
    );
  }

  return false;
}

workerScope.onmessage = (event: MessageEvent<unknown>) => {
  const payload = event.data;
  if (!isValidWorkerRequest(payload)) {
    workerScope.postMessage({
      type: "ERROR",
      requestId: -1,
      message: "Invalid worker request payload."
    });
    return;
  }

  try {
    const startMs = performance.now();

    if (payload.type === "SCRUB") {
      const preprocessed = preprocessInput(payload.rawText);
      const detailed = scrubWithDetails(preprocessed.text, {
        allowUnmasked: payload.allowUnmasked,
        manualMasks: payload.manualMasks,
        disabledCategories: payload.disabledCategories
      });
      const elapsedMs = Math.max(0, Math.round(performance.now() - startMs));

      workerScope.postMessage({
        type: "SCRUB_RESULT",
        requestId: payload.requestId,
        preprocessedText: preprocessed.text,
        truncatedLinesCount: preprocessed.truncatedLinesCount,
        result: detailed.result,
        matches: detailed.matches,
        elapsedMs
      });
      return;
    }

    const meta = analyzeLogWithMeta(payload.scrubbedText, { runScope: payload.runScope });
    const elapsedMs = Math.max(0, Math.round(performance.now() - startMs));

    workerScope.postMessage({
      type: "ANALYZE_RESULT",
      requestId: payload.requestId,
      analysis: meta.result,
      runCount: meta.runCount,
      activeRunScope: meta.activeRunScope,
      runStartLine: meta.runStartLine,
      independentSecondaryTrigger: meta.independentSecondaryTrigger,
      elapsedMs
    });
  } catch (err: unknown) {
    workerScope.postMessage({
      type: "ERROR",
      requestId: payload.requestId,
      message: err instanceof Error ? err.message : "Worker operation failed."
    });
  }
};
