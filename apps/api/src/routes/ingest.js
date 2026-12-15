import { Router } from "express";
import { z } from "zod";
import { loadEnv } from "../config/env.js";
import { requireIngestKey } from "../middleware/requireIngestKey.js";
import { validateBody } from "../middleware/validate.js";
import { enqueueIngestEvents } from "../services/ingestService.js";

const IngestEventSchema = z.object({
  eventId: z.string().trim().min(1).max(100),
  message: z.string().min(1).max(2000),
  stack: z.string().max(16000).optional(),
  requestId: z.string().max(120).optional(),
  release: z.string().trim().min(1).max(120).optional(),
  severity: z.enum(["FATAL", "ERROR", "WARN", "INFO"]).optional(),
  occurredAt: z.string().datetime({ offset: true }).optional()
});

const IngestBatchSchema = z.object({
  events: z.array(IngestEventSchema).min(1).max(100)
});

export const ingestRouter = Router();

ingestRouter.post("/events", requireIngestKey, validateBody(IngestBatchSchema), async (req, res, next) => {
  try {
    const result = await enqueueIngestEvents(
      loadEnv(),
      req.ingestProject.projectId,
      req.body.events
    );
    res.status(202).json({ accepted: true, ...result });
  } catch (err) {
    if (err?.statusCode === 429 && err?.retryAfterSeconds) {
      res.setHeader("Retry-After", String(err.retryAfterSeconds));
    }
    next(err);
  }
});
