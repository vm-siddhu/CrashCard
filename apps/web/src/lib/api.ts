import type { AnalysisResult, Diagnosis } from "@crashcard/core";

export interface AnalyzeApiResponse {
  source: "ai" | "fallback";
  diagnosis: Diagnosis;
  cached: boolean;
}

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:4000"
).replace(/\/+$/, "");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAnalyzeApiResponse(value: unknown): value is AnalyzeApiResponse {
  if (!isRecord(value)) return false;
  const source = value["source"];
  const cached = value["cached"];
  const diagnosis = value["diagnosis"];
  if ((source !== "ai" && source !== "fallback") || typeof cached !== "boolean") {
    return false;
  }
  if (!isRecord(diagnosis)) return false;
  return (
    typeof diagnosis["triggerId"] === "string" &&
    typeof diagnosis["headline"] === "string" &&
    typeof diagnosis["explanation"] === "string" &&
    typeof diagnosis["whyThisIsTheTrigger"] === "string" &&
    Array.isArray(diagnosis["fixes"]) &&
    Array.isArray(diagnosis["evidenceLines"])
  );
}

export async function requestAiDiagnosis(
  analysis: AnalysisResult,
  signal?: AbortSignal
): Promise<AnalyzeApiResponse> {
  // Send ONLY the scrubbed shortlist (2-3 candidates with +-10 context lines) — never raw logs.
  const shortlist = {
    candidates: analysis.candidates.slice(0, 3).map((candidate) => ({
      ...candidate,
      contextLines: candidate.contextLines.slice(0, 25).map((line) => ({
        lineNumber: line.lineNumber,
        text: line.text.slice(0, 800)
      }))
    })),
    topPatterns: analysis.topPatterns.slice(0, 12),
    toolHint: analysis.toolHint,
    ruleConfidence: analysis.ruleConfidence
  };

  const response = await fetch(`${API_BASE_URL}/api/analyze`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(shortlist),
    signal
  });

  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    if (isRecord(payload) && isRecord(payload["error"]) && typeof payload["error"]["message"] === "string") {
      throw new Error(payload["error"]["message"]);
    }
    throw new Error(`API returned status ${response.status}`);
  }

  if (!isAnalyzeApiResponse(payload)) {
    throw new Error("Unexpected response shape from /api/analyze");
  }

  return payload;
}
