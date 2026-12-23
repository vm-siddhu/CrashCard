import { z } from "zod";

export const PatternSummarySchema = z.object({
  id: z.string().min(1).max(64),
  signature: z.string().min(1).max(300),
  classKey: z.string().max(64).nullable(),
  severity: z.enum(["FATAL", "ERROR", "WARN", "INFO"]),
  count: z.number().int().positive(),
  firstLine: z.number().int().positive(),
  lastLine: z.number().int().positive(),
  lineNumbers: z.array(z.number().int().positive()).max(50).optional(),
  firstTimestamp: z.number().optional(),
  sample: z.string().min(1).max(400)
});

export const TriggerCandidateSchema = z.object({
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

export const TimelineBucketSchema = z.object({
  label: z.string().min(1).max(64),
  errorCount: z.number().int().nonnegative(),
  warnCount: z.number().int().nonnegative(),
  isTriggerBucket: z.boolean(),
  inCascadeWindow: z.boolean()
});

export const DiagnosisSchema = z.object({
  triggerId: z.string().min(1).max(64),
  headline: z.string().min(1).max(200),
  explanation: z.string().min(1).max(1500),
  whyThisIsTheTrigger: z.string().min(1).max(1000),
  confidence: z.enum(["high", "medium", "low"]),
  fixes: z
    .array(
      z.object({
        step: z.string().min(1).max(400),
        command: z.string().min(1).max(240).optional(),
        caution: z.string().min(1).max(300).optional()
      })
    )
    .min(1)
    .max(6),
  evidenceLines: z.array(z.number().int().positive()).max(20)
});

export const CardPayloadSchema = z.object({
  toolHint: z.string().max(100).optional(),
  ruleConfidence: z.enum(["high", "medium", "low"]),
  usedLineOrderFallback: z.boolean(),
  truncatedStartNotice: z.boolean(),
  trigger: TriggerCandidateSchema,
  runnerUp: TriggerCandidateSchema.nullable().optional(),
  cascadeGroups: z.array(PatternSummarySchema).max(50),
  cascadeTotalEvents: z.number().int().nonnegative(),
  timeline: z.array(TimelineBucketSchema).max(60),
  diagnosis: DiagnosisSchema.nullable(),
  diagnosisSource: z.enum(["ai", "fallback", "offline"]).optional()
});
