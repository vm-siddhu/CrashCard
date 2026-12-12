import type { AnalysisResult, CardPayload, Diagnosis, FixMemory } from "@crashcard/core";
import { loadAuthSession } from "@/lib/authStorage";
import { getOrCreateDeviceId } from "@/lib/deviceId";

export interface AnalyzeApiResponse {
  source: "ai" | "fallback";
  diagnosis: Diagnosis;
  cached: boolean;
}

export interface CreateCardApiResponse {
  id: string;
  url: string;
  deleteToken: string;
  expiresAt: string;
}

export interface DebugCardApiResponse {
  id: string;
  payload: CardPayload;
  redactionSummary: Record<string, number>;
  createdAt: string;
  expiresAt: string;
  viewCount: number;
}

export interface MemoryMatchApiResponse {
  matchType: "exact" | "class" | "none";
  matches: FixMemory[];
}

export interface CreateFixMemoryPayload {
  exactKey: string;
  classKey: string | null;
  errorTitle: string;
  note: string;
  projectLabel?: string;
  toolHint?: string;
}

const DELETE_TOKENS_STORAGE_KEY = "crashcard_delete_tokens";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:4000"
).replace(/\/+$/, "");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractApiErrorMessage(payload: unknown, fallbackStatus: number): string {
  if (
    isRecord(payload) &&
    isRecord(payload["error"]) &&
    typeof payload["error"]["message"] === "string"
  ) {
    return payload["error"]["message"];
  }
  return `API returned status ${fallbackStatus}`;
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

function isCreateCardApiResponse(value: unknown): value is CreateCardApiResponse {
  if (!isRecord(value)) return false;
  return (
    typeof value["id"] === "string" &&
    typeof value["url"] === "string" &&
    typeof value["deleteToken"] === "string" &&
    typeof value["expiresAt"] === "string"
  );
}

function isDebugCardApiResponse(value: unknown): value is DebugCardApiResponse {
  if (!isRecord(value)) return false;
  return (
    typeof value["id"] === "string" &&
    isRecord(value["payload"]) &&
    isRecord(value["redactionSummary"]) &&
    typeof value["createdAt"] === "string" &&
    typeof value["expiresAt"] === "string" &&
    typeof value["viewCount"] === "number"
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
    throw new Error(extractApiErrorMessage(payload, response.status));
  }

  if (!isAnalyzeApiResponse(payload)) {
    throw new Error("Unexpected response shape from /api/analyze");
  }

  return payload;
}

export async function createDebugCard(
  cardPayload: CardPayload,
  redactionSummary: Record<string, number>,
  expiresInDays: 1 | 7 | 30
): Promise<CreateCardApiResponse> {
  const response = await fetch(`${API_BASE_URL}/api/cards`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      payload: cardPayload,
      redactionSummary,
      expiresInDays
    })
  });

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(extractApiErrorMessage(payload, response.status));
  }

  if (!isCreateCardApiResponse(payload)) {
    throw new Error("Unexpected response shape from /api/cards");
  }

  return payload;
}

export async function fetchDebugCard(
  id: string,
  signal?: AbortSignal
): Promise<DebugCardApiResponse | null> {
  const response = await fetch(`${API_BASE_URL}/api/cards/${encodeURIComponent(id)}`, {
    method: "GET",
    signal
  });

  if (response.status === 404) {
    return null;
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(extractApiErrorMessage(payload, response.status));
  }

  if (!isDebugCardApiResponse(payload)) {
    throw new Error("Unexpected response shape from /api/cards/:id");
  }

  return payload;
}

export async function deleteDebugCard(id: string, deleteToken: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/cards/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: {
      "X-Delete-Token": deleteToken
    }
  });

  if (response.status === 404) {
    return;
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(extractApiErrorMessage(payload, response.status));
  }
}

function readDeleteTokenMap(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(DELETE_TOKENS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return {};
    const result: Record<string, string> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val === "string") {
        result[key] = val;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function saveCardDeleteToken(cardId: string, token: string): void {
  try {
    const current = readDeleteTokenMap();
    current[cardId] = token;
    window.localStorage.setItem(DELETE_TOKENS_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors in restricted browsing modes.
  }
}

export function getCardDeleteToken(cardId: string): string | null {
  const current = readDeleteTokenMap();
  return current[cardId] ?? null;
}

export function removeCardDeleteToken(cardId: string): void {
  try {
    const current = readDeleteTokenMap();
    delete current[cardId];
    window.localStorage.setItem(DELETE_TOKENS_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage errors.
  }
}

function isFixMemory(value: unknown): value is FixMemory {
  if (!isRecord(value)) return false;
  return (
    typeof value["id"] === "string" &&
    typeof value["ownerId"] === "string" &&
    typeof value["exactKey"] === "string" &&
    typeof value["errorTitle"] === "string" &&
    typeof value["note"] === "string" &&
    typeof value["workedCount"] === "number" &&
    typeof value["failedCount"] === "number" &&
    typeof value["createdAt"] === "string"
  );
}

export async function createFixMemory(input: CreateFixMemoryPayload): Promise<FixMemory> {
  const session = loadAuthSession();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Device-Id": getOrCreateDeviceId()
  };
  if (session?.accessToken) {
    headers["Authorization"] = `Bearer ${session.accessToken}`;
  }
  const response = await fetch(`${API_BASE_URL}/api/memory`, {
    method: "POST",
    headers,
    body: JSON.stringify(input)
  });

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(extractApiErrorMessage(payload, response.status));
  }
  if (!isRecord(payload) || !isFixMemory(payload["memory"])) {
    throw new Error("Unexpected response shape from POST /api/memory");
  }
  return payload["memory"];
}

export async function matchFixMemories(
  exactKey: string,
  classKey: string | null,
  signal?: AbortSignal
): Promise<MemoryMatchApiResponse> {
  const params = new URLSearchParams({ exact: exactKey });
  if (classKey) {
    params.set("class", classKey);
  }

  const response = await fetch(`${API_BASE_URL}/api/memory/match?${params.toString()}`, {
    method: "GET",
    headers: {
      "X-Device-Id": getOrCreateDeviceId()
    },
    signal
  });

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(extractApiErrorMessage(payload, response.status));
  }

  if (
    !isRecord(payload) ||
    (payload["matchType"] !== "exact" &&
      payload["matchType"] !== "class" &&
      payload["matchType"] !== "none") ||
    !Array.isArray(payload["matches"])
  ) {
    throw new Error("Unexpected response shape from GET /api/memory/match");
  }

  return {
    matchType: payload["matchType"],
    matches: payload["matches"].filter(isFixMemory)
  };
}

export async function listFixMemories(signal?: AbortSignal): Promise<FixMemory[]> {
  const response = await fetch(`${API_BASE_URL}/api/memory`, {
    method: "GET",
    headers: {
      "X-Device-Id": getOrCreateDeviceId()
    },
    signal
  });

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(extractApiErrorMessage(payload, response.status));
  }
  if (!isRecord(payload) || !Array.isArray(payload["memories"])) {
    throw new Error("Unexpected response shape from GET /api/memory");
  }
  return payload["memories"].filter(isFixMemory);
}

export async function sendFixMemoryFeedback(
  memoryId: string,
  worked: boolean
): Promise<FixMemory> {
  const response = await fetch(
    `${API_BASE_URL}/api/memory/${encodeURIComponent(memoryId)}/feedback`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "X-Device-Id": getOrCreateDeviceId()
      },
      body: JSON.stringify({ worked })
    }
  );

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(extractApiErrorMessage(payload, response.status));
  }
  if (!isRecord(payload) || !isFixMemory(payload["memory"])) {
    throw new Error("Unexpected response shape from PATCH /api/memory/:id/feedback");
  }
  return payload["memory"];
}

export async function deleteFixMemory(memoryId: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/memory/${encodeURIComponent(memoryId)}`, {
    method: "DELETE",
    headers: {
      "X-Device-Id": getOrCreateDeviceId()
    }
  });

  if (response.status === 404) return;

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(extractApiErrorMessage(payload, response.status));
  }
}
