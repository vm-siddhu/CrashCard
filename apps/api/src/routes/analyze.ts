import { Router } from "express";
import { z } from "zod";
import { hasUsableGeminiKey, loadEnv } from "../config/env.js";
import { analyzeRateLimiter } from "../middleware/rateLimit.js";
import { validateBody } from "../middleware/validate.js";
import {
  canSpendAiBudget,
  getCachedDiagnosis,
  hashShortlistPayload,
  recordAiSpend,
  setCachedDiagnosis
} from "../services/aiBudget.js";
import { filterDangerousDiagnosisCommands } from "../services/commandFilter.js";
import {
  buildFallbackDiagnosis,
  generateAiDiagnosis,
  type AnalyzeShortlistPayload
} from "../services/llm.js";

const PatternSummarySchema = z.object({
  id: z.string().min(1).max(64),
  signature: z.string().min(1).max(300),
  classKey: z.string().max(64).nullable(),
  severity: z.enum(["FATAL", "ERROR", "WARN", "INFO"]),
  count: z.number().int().positive(),
  firstLine: z.number().int().positive(),
  lastLine: z.number().int().positive(),
  firstTimestamp: z.number().optional(),
  sample: z.string().min(1).max(400)
});

const TriggerCandidateSchema = z.object({
  id: z.string().min(1).max(64),
  pattern: PatternSummarySchema,
  score: z.number(),
  knownErrorId: z.string().max(64).optional(),
  contextLines: z
    .array(
      z.object({
        lineNumber: z.number().int().positive(),
        text: z.string().max(1000)
      })
    )
    .max(25)
});

const AnalyzeRequestSchema = z.object({
  candidates: z.array(TriggerCandidateSchema).min(1).max(3),
  topPatterns: z.array(PatternSummarySchema).max(20),
  toolHint: z.string().max(100).optional(),
  ruleConfidence: z.enum(["high", "medium", "low"])
});

export const analyzeRouter = Router();

analyzeRouter.post(
  "/analyze",
  analyzeRateLimiter,
  validateBody(AnalyzeRequestSchema),
  async (req, res) => {
    const env = loadEnv();
    const shortlist = req.body as AnalyzeShortlistPayload;
    const cacheKey = hashShortlistPayload(shortlist);

    const cached = getCachedDiagnosis(cacheKey);
    if (cached) {
      res.status(200).json({
        source: "ai",
        diagnosis: cached,
        cached: true
      });
      return;
    }

    const clientIp = req.ip || "unknown";
    const budgetCheck = canSpendAiBudget(
      clientIp,
      env.AI_DAILY_GLOBAL_LIMIT,
      env.AI_DAILY_IP_LIMIT
    );

    if (!hasUsableGeminiKey(env) || !budgetCheck.allowed) {
      const fallback = filterDangerousDiagnosisCommands(buildFallbackDiagnosis(shortlist));
      res.status(200).json({
        source: "fallback",
        diagnosis: fallback,
        cached: false
      });
      return;
    }

    try {
      recordAiSpend(clientIp);
      const aiDiagnosis = await generateAiDiagnosis(env, shortlist);
      const safeDiagnosis = filterDangerousDiagnosisCommands(aiDiagnosis);
      setCachedDiagnosis(cacheKey, safeDiagnosis);

      res.status(200).json({
        source: "ai",
        diagnosis: safeDiagnosis,
        cached: false
      });
    } catch (err: unknown) {
      // Never log request bodies or secret keys; log only short failure reason.
      console.warn(
        "AI diagnosis unavailable; serving knownErrors fallback:",
        err instanceof Error ? err.message : "Unknown error"
      );
      const fallback = filterDangerousDiagnosisCommands(buildFallbackDiagnosis(shortlist));
      res.status(200).json({
        source: "fallback",
        diagnosis: fallback,
        cached: false
      });
    }
  }
);
