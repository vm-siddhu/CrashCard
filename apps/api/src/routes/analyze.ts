import { Router } from "express";
import { z } from "zod";
import { hasUsableGeminiKey, loadEnv } from "../config/env.js";
import { analyzeRateLimiter } from "../middleware/rateLimit.js";
import { validateBody } from "../middleware/validate.js";
import { PatternSummarySchema, TriggerCandidateSchema } from "../schemas/crashcard.js";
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
  scrubShortlistPayload,
  type AnalyzeShortlistPayload
} from "../services/llm.js";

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
    // Re-scrub every incoming candidate, context line, and pattern summary on the server
    // BEFORE cache lookup, fallback, or sending to Gemini.
    const shortlist = scrubShortlistPayload(req.body as AnalyzeShortlistPayload);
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
