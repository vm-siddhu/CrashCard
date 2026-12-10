import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { scrub, type CardPayload } from "@crashcard/core";
import type { AppEnv } from "../config/env.js";
import { getSupabaseAdminClient } from "../lib/supabase.js";
import { HttpError } from "../middleware/errorHandler.js";

export interface DebugCardRecord {
  id: string;
  payload: CardPayload;
  redactionSummary: Record<string, number>;
  createdAt: string;
  expiresAt: string;
  viewCount: number;
}

interface DebugCardDbRow {
  id: string;
  delete_token_hash: string;
  payload: CardPayload;
  redaction_summary: Record<string, number>;
  created_at: string;
  expires_at: string;
  view_count: number;
}

function scrubAllStringsRecursively(
  value: unknown,
  addedCounts: Record<string, number>
): unknown {
  if (typeof value === "string") {
    const scrubbed = scrub(value);
    for (const [category, count] of Object.entries(scrubbed.counts)) {
      addedCounts[category] = (addedCounts[category] ?? 0) + count;
    }
    return scrubbed.text;
  }

  if (Array.isArray(value)) {
    return value.map((item) => scrubAllStringsRecursively(item, addedCounts));
  }

  if (typeof value === "object" && value !== null) {
    const result: Record<string, unknown> = {};
    for (const [key, fieldValue] of Object.entries(value)) {
      if (fieldValue !== undefined) {
        result[key] = scrubAllStringsRecursively(fieldValue, addedCounts);
      }
    }
    return result;
  }

  return value;
}

export function scrubCardPayloadSafetyNet(
  payload: CardPayload,
  incomingSummary: Record<string, number>
): { scrubbedPayload: CardPayload; redactionSummary: Record<string, number> } {
  const extraCounts: Record<string, number> = {};
  const scrubbedPayload = scrubAllStringsRecursively(payload, extraCounts) as CardPayload;

  const mergedSummary: Record<string, number> = { ...incomingSummary };
  for (const [category, count] of Object.entries(extraCounts)) {
    if (count > 0) {
      mergedSummary[category] = (mergedSummary[category] ?? 0) + count;
    }
  }

  return { scrubbedPayload, redactionSummary: mergedSummary };
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function timingSafeHexEquals(aHex: string, bHex: string): boolean {
  if (aHex.length !== bHex.length) return false;
  const bufA = Buffer.from(aHex, "utf8");
  const bufB = Buffer.from(bHex, "utf8");
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

export async function createDebugCard(
  env: AppEnv,
  payload: CardPayload,
  redactionSummaryInput: Record<string, number>,
  expiresInDays: 1 | 7 | 30
): Promise<{ id: string; deleteToken: string; expiresAt: string }> {
  const supabase = getSupabaseAdminClient(env);
  const id = randomBytes(16).toString("base64url");
  const deleteToken = randomBytes(24).toString("base64url");
  const deleteTokenHash = sha256Hex(deleteToken);
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString();

  const { scrubbedPayload, redactionSummary } = scrubCardPayloadSafetyNet(
    payload,
    redactionSummaryInput
  );

  const { error } = await supabase.from("debug_cards").insert({
    id,
    delete_token_hash: deleteTokenHash,
    payload: scrubbedPayload,
    redaction_summary: redactionSummary,
    expires_at: expiresAt
  });

  if (error) {
    console.error("Supabase debug_cards insert error:", error.code, error.message);
    throw new HttpError(500, "CARD_SAVE_FAILED", "Could not store debug card.");
  }

  return { id, deleteToken, expiresAt };
}

export async function getActiveDebugCard(
  env: AppEnv,
  id: string
): Promise<DebugCardRecord | null> {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("debug_cards")
    .select("id, payload, redaction_summary, created_at, expires_at, view_count")
    .eq("id", id)
    .maybeSingle<Omit<DebugCardDbRow, "delete_token_hash">>();

  if (error) {
    throw new HttpError(500, "CARD_FETCH_FAILED", "Could not load debug card.");
  }

  if (!data) {
    return null;
  }

  if (new Date(data.expires_at).getTime() <= Date.now()) {
    return null;
  }

  const nextViewCount = data.view_count + 1;
  const { error: updateErr } = await supabase
    .from("debug_cards")
    .update({ view_count: nextViewCount })
    .eq("id", id);

  if (updateErr) {
    console.warn("Failed to increment debug card view_count:", updateErr.message);
  }

  return {
    id: data.id,
    payload: data.payload,
    redactionSummary: data.redaction_summary,
    createdAt: data.created_at,
    expiresAt: data.expires_at,
    viewCount: updateErr ? data.view_count : nextViewCount
  };
}

export async function deleteDebugCardByToken(
  env: AppEnv,
  id: string,
  deleteToken: string
): Promise<"deleted" | "not_found" | "invalid_token"> {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("debug_cards")
    .select("id, delete_token_hash, expires_at")
    .eq("id", id)
    .maybeSingle<Pick<DebugCardDbRow, "id" | "delete_token_hash" | "expires_at">>();

  if (error) {
    throw new HttpError(500, "CARD_DELETE_FAILED", "Could not delete debug card.");
  }

  if (!data || new Date(data.expires_at).getTime() <= Date.now()) {
    return "not_found";
  }

  const presentedHash = sha256Hex(deleteToken);
  if (!timingSafeHexEquals(presentedHash, data.delete_token_hash)) {
    return "invalid_token";
  }

  const { error: deleteErr } = await supabase.from("debug_cards").delete().eq("id", id);
  if (deleteErr) {
    throw new HttpError(500, "CARD_DELETE_FAILED", "Could not delete debug card.");
  }

  return "deleted";
}

export async function cleanupExpiredDebugCards(env: AppEnv): Promise<number> {
  const supabase = getSupabaseAdminClient(env);
  const nowIso = new Date().toISOString();

  const { data, error } = await supabase
    .from("debug_cards")
    .delete()
    .lt("expires_at", nowIso)
    .select("id");

  if (error) {
    throw new HttpError(500, "CLEANUP_FAILED", "Could not clean up expired debug cards.");
  }

  return data?.length ?? 0;
}
