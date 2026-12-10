import { createHash } from "node:crypto";
import type { Diagnosis } from "@crashcard/core";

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
