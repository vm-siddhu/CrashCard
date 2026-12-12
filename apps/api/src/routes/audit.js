import { Router } from "express";
import { z } from "zod";
import { loadEnv } from "../config/env.js";
import { HttpError } from "../middleware/errorHandler.js";
import { projectsRateLimiter } from "../middleware/rateLimit.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { formatAuditCsv, listAuditLogs } from "../services/auditService.js";

const AuditQuerySchema = z.object({
  projectId: z.string().uuid().optional(),
  action: z.string().trim().max(64).optional(),
  q: z.string().trim().max(120).optional(),
  days: z.coerce.number().int().refine((v) => v === 7 || v === 30 || v === 90).default(30),
  limit: z.coerce.number().int().min(1).max(200).default(50)
});

function parseAuditFilters(query) {
  const parsed = AuditQuerySchema.safeParse({
    projectId: query.projectId || undefined,
    action: query.action || undefined,
    q: query.q || undefined,
    days: query.days ?? 30,
    limit: query.limit ?? 50
  });
  if (!parsed.success) {
    throw new HttpError(400, "VALIDATION_ERROR", "Invalid audit log filter parameters.");
  }
  return parsed.data;
}

export const auditRouter = Router();
auditRouter.use("/audit-logs", requireAuth, projectsRateLimiter, (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

auditRouter.get("/audit-logs", async (req, res, next) => {
  try {
    const filters = parseAuditFilters(req.query);
    const entries = await listAuditLogs(loadEnv(), req.user.id, filters);
    res.status(200).json({ entries });
  } catch (err) {
    next(err);
  }
});

auditRouter.get("/audit-logs/export", async (req, res, next) => {
  try {
    const format = String(req.query.format || "json").toLowerCase();
    if (format !== "csv" && format !== "json") {
      throw new HttpError(400, "VALIDATION_ERROR", "Export format must be csv or json.");
    }
    const filters = parseAuditFilters(req.query);
    const entries = await listAuditLogs(loadEnv(), req.user.id, { ...filters, limit: 200 });
    const stamp = new Date().toISOString().slice(0, 10);

    if (format === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="crashcard-audit-${stamp}.csv"`);
      res.status(200).send(formatAuditCsv(entries));
      return;
    }

    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="crashcard-audit-${stamp}.json"`);
    res.status(200).send(JSON.stringify({ exportedAt: new Date().toISOString(), entries }, null, 2));
  } catch (err) {
    next(err);
  }
});
