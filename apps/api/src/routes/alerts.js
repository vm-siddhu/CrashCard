import { Router } from "express";
import { z } from "zod";
import { loadEnv } from "../config/env.js";
import { HttpError } from "../middleware/errorHandler.js";
import { projectsRateLimiter } from "../middleware/rateLimit.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { validateBody } from "../middleware/validate.js";
import {
  createProjectAlertRule,
  deleteProjectAlertRule,
  listProjectAlerts,
  testAlertRule,
  updateProjectAlertRule
} from "../services/alertsService.js";

const CreateRuleSchema = z.object({
  projectId: z.string().uuid(),
  name: z.string().trim().min(1).max(100),
  enabled: z.boolean().default(true),
  severityMin: z.enum(["WARN", "ERROR", "FATAL"]).default("ERROR"),
  thresholdCount: z.coerce.number().int().min(1).max(10000).default(1),
  windowMinutes: z.coerce.number().int().min(1).max(1440).default(5),
  cooldownMinutes: z.coerce.number().int().min(1).max(1440).default(15),
  channelType: z.enum(["slack", "discord", "webhook"]).default("webhook"),
  webhookUrl: z.string().trim().min(8).max(1000)
});

const UpdateRuleSchema = CreateRuleSchema.omit({ projectId: true }).partial();
const UuidSchema = z.string().uuid();

function parseUuid(value, label) {
  const parsed = UuidSchema.safeParse(value);
  if (!parsed.success) throw new HttpError(400, "INVALID_ID", `Invalid ${label} ID.`);
  return parsed.data;
}

export const alertsRouter = Router();
alertsRouter.use("/alerts", requireAuth, projectsRateLimiter, (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

alertsRouter.get("/alerts", async (req, res, next) => {
  try {
    const projectId = parseUuid(req.query.projectId, "project");
    const result = await listProjectAlerts(loadEnv(), projectId, req.user.id);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

alertsRouter.post("/alerts", validateBody(CreateRuleSchema), async (req, res, next) => {
  try {
    const rule = await createProjectAlertRule(loadEnv(), req.user, req.body);
    res.status(201).json({ rule });
  } catch (err) {
    next(err);
  }
});

alertsRouter.patch("/alerts/:id", validateBody(UpdateRuleSchema), async (req, res, next) => {
  try {
    const ruleId = parseUuid(req.params.id, "alert rule");
    const rule = await updateProjectAlertRule(loadEnv(), ruleId, req.user, req.body);
    res.status(200).json({ rule });
  } catch (err) {
    next(err);
  }
});

alertsRouter.delete("/alerts/:id", async (req, res, next) => {
  try {
    const ruleId = parseUuid(req.params.id, "alert rule");
    await deleteProjectAlertRule(loadEnv(), ruleId, req.user);
    res.status(200).json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

alertsRouter.post("/alerts/:id/test", async (req, res, next) => {
  try {
    const ruleId = parseUuid(req.params.id, "alert rule");
    const result = await testAlertRule(loadEnv(), ruleId, req.user);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});
