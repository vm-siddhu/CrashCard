import {
  preprocessInput,
  scrubWithDetails,
  type DetailedRedactionMatch,
  type ScrubResult
} from "@crashcard/core";

export type WorkerRequest = {
  type: "SCRUB";
  requestId: number;
  rawText: string;
  allowUnmasked: string[];
  manualMasks: string[];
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
      type: "ERROR";
      requestId: number;
      message: string;
    };

interface WorkerScope {
  onmessage: ((event: MessageEvent<unknown>) => void) | null;
  postMessage: (message: WorkerResponse) => void;
}

const workerScope = globalThis as unknown as WorkerScope;

function isScrubRequest(value: unknown): value is WorkerRequest {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    record["type"] === "SCRUB" &&
    typeof record["requestId"] === "number" &&
    typeof record["rawText"] === "string" &&
    Array.isArray(record["allowUnmasked"]) &&
    Array.isArray(record["manualMasks"])
  );
}

workerScope.onmessage = (event: MessageEvent<unknown>) => {
  const payload = event.data;
  if (!isScrubRequest(payload)) {
    workerScope.postMessage({
      type: "ERROR",
      requestId: -1,
      message: "Invalid worker request payload."
    });
    return;
  }

  try {
    const startMs = performance.now();
    const preprocessed = preprocessInput(payload.rawText);
    const detailed = scrubWithDetails(preprocessed.text, {
      allowUnmasked: payload.allowUnmasked,
      manualMasks: payload.manualMasks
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
  } catch (err: unknown) {
    workerScope.postMessage({
      type: "ERROR",
      requestId: payload.requestId,
      message: err instanceof Error ? err.message : "Failed to scrub log."
    });
  }
};
