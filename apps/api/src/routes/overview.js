import { Router } from "express";
import { z } from "zod";
import { loadEnv } from "../config/env.js";
import { HttpError } from "../middleware/errorHandler.js";
import { projectsRateLimiter } from "../middleware/rateLimit.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { getOverviewAnalytics } from "../services/overviewService.js";

const OverviewQuerySchema = z.object({
  projectId: z.string().uuid().optional(),
  range: z.enum(["24h", "7d", "30d"]).default("7d")
});

export const overviewRouter = Router();
overviewRouter.use("/overview", requireAuth, projectsRateLimiter, (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

overviewRouter.get("/overview", async (req, res, next) => {
  try {
    const parsed = OverviewQuerySchema.safeParse({
      projectId: req.query.projectId || undefined,
      range: req.query.range || "7d"
    });
    if (!parsed.success) {
      throw new HttpError(400, "VALIDATION_ERROR", "Invalid overview query parameters.");
    }
    const overview = await getOverviewAnalytics(loadEnv(), req.user.id, parsed.data);
    res.status(200).json(overview);
  } catch (err) {
    next(err);
  }
});
