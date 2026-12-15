import { createHash } from "node:crypto";
import type { Diagnosis } from "@crashcard/core";
import { hasUsableSupabaseEnv, type AppEnv } from "../config/env.js";
import { getSupabaseAdminClient } from "../lib/supabase.js";

const MAX_CACHE_ENTRIES = 200;

interface BudgetState {
  utcDate: string;
  globalCount: number;
  ipCounts: Map<string, number>;
}

const diagnosisCache = new Map<string, Diagnosis>();

let budgetState: BudgetState = {
  utcDate: getUtcDayKey(),
  globalCount: 0,
  ipCounts: new Map<string, number>()
};

function getUtcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function resetIfNewDay(): void {
  const today = getUtcDayKey();
  if (budgetState.utcDate !== today) {
    budgetState = {
      utcDate: today,
      globalCount: 0,
      ipCounts: new Map<string, number>()
    };
  }
}

export function hashShortlistPayload(payload: unknown): string {
  const serialized = JSON.stringify(payload);
  return createHash("sha256").update(serialized).digest("hex");
}

export function getCachedDiagnosis(cacheKey: string): Diagnosis | undefined {
  return diagnosisCache.get(cacheKey);
}

export function setCachedDiagnosis(cacheKey: string, diagnosis: Diagnosis): void {
  if (diagnosisCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = diagnosisCache.keys().next().value;
    if (oldestKey !== undefined) {
      diagnosisCache.delete(oldestKey);
    }
  }
  diagnosisCache.set(cacheKey, diagnosis);
}

export function canSpendAiBudget(
  ipAddress: string,
  globalLimit: number,
  ipLimit: number
): { allowed: boolean; reason?: "global_limit" | "ip_limit" } {
  resetIfNewDay();

  if (budgetState.globalCount >= globalLimit) {
    return { allowed: false, reason: "global_limit" };
  }

  const currentIpCount = budgetState.ipCounts.get(ipAddress) ?? 0;
  if (currentIpCount >= ipLimit) {
    return { allowed: false, reason: "ip_limit" };
  }

  return { allowed: true };
}

export function recordAiSpend(ipAddress: string): void {
  resetIfNewDay();
  budgetState.globalCount += 1;
  budgetState.ipCounts.set(ipAddress, (budgetState.ipCounts.get(ipAddress) ?? 0) + 1);
}

export async function consumeAiBudget(
  env: AppEnv,
  ipAddress: string
): Promise<{ allowed: boolean; reason?: "global_limit" | "ip_limit" }> {
  if (hasUsableSupabaseEnv(env)) {
    try {
      const ipHash = createHash("sha256").update(ipAddress).digest("hex");
      const supabase = getSupabaseAdminClient(env);
      const { data, error } = await supabase.rpc("try_consume_ai_budget", {
        p_ip_hash: ipHash,
        p_global_limit: env.AI_DAILY_GLOBAL_LIMIT,
        p_ip_limit: env.AI_DAILY_IP_LIMIT
      });
      const row = Array.isArray(data) ? data[0] : data;
      if (!error && row && typeof row.allowed === "boolean") {
        return {
          allowed: row.allowed,
          reason: row.reason === "global_limit" || row.reason === "ip_limit" ? row.reason : undefined
        };
      }
    } catch {
      // Fall back to in-memory counter if Postgres migration hasn't run yet.
    }
  }

  const check = canSpendAiBudget(ipAddress, env.AI_DAILY_GLOBAL_LIMIT, env.AI_DAILY_IP_LIMIT);
  if (check.allowed) {
    recordAiSpend(ipAddress);
  }
  return check;
}
