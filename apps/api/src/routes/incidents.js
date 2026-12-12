import { Router } from "express";
import { z } from "zod";
import { loadEnv } from "../config/env.js";
import { HttpError } from "../middleware/errorHandler.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { projectsRateLimiter } from "../middleware/rateLimit.js";
import { validateBody } from "../middleware/validate.js";
import {
  changeIncidentStatus,
  getIncidentDetail,
  getProjectFailedJobs,
  getProjectIncidents,
  retryProjectFailedJob
} from "../services/incidentsService.js";
import { addIncidentFix } from "../services/releasesService.js";
import { recordAuditEvent } from "../services/auditService.js";

const UpdateStatusSchema = z.object({
  status: z.enum(["open", "investigating", "resolved", "ignored"])
});

const FixNoteSchema = z.object({
  note: z.string().trim().min(1, "Fix note is required.").max(500)
});

const ListQuerySchema = z.object({
  status: z.enum(["open", "investigating", "resolved", "ignored"]).optional(),
  severity: z.enum(["FATAL", "ERROR", "WARN", "INFO"]).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).default(0)
});

const UuidSchema = z.string().uuid();

function parseUuid(value, label) {
  const parsed = UuidSchema.safeParse(value);
  if (!parsed.success) {
    throw new HttpError(400, "INVALID_ID", `Invalid ${label} ID.`);
  }
  return parsed.data;
}

export const incidentsRouter = Router();
incidentsRouter.use(requireAuth, projectsRateLimiter);
incidentsRouter.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

incidentsRouter.get("/projects/:id/incidents", async (req, res, next) => {
  try {
    const projectId = parseUuid(req.params.id, "project");
    const parsedQuery = ListQuerySchema.safeParse({
      status: req.query.status || undefined,
      severity: req.query.severity || undefined,
      limit: req.query.limit,
      offset: req.query.offset
    });
    if (!parsedQuery.success) {
      throw new HttpError(400, "VALIDATION_ERROR", "Invalid incident query filters.");
    }
    const result = await getProjectIncidents(loadEnv(), projectId, req.user.id, parsedQuery.data);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

incidentsRouter.get("/incidents/:id", async (req, res, next) => {
  try {
    const incidentId = parseUuid(req.params.id, "incident");
    const detail = await getIncidentDetail(loadEnv(), incidentId, req.user.id);
    res.status(200).json(detail);
  } catch (err) {
    next(err);
  }
});

incidentsRouter.patch("/incidents/:id", validateBody(UpdateStatusSchema), async (req, res, next) => {
  try {
    const incidentId = parseUuid(req.params.id, "incident");
    const incident = await changeIncidentStatus(loadEnv(), incidentId, req.user.id, req.body.status, req.user.email);
    res.status(200).json({ incident });
  } catch (err) {
    next(err);
  }
});

incidentsRouter.post("/incidents/:id/fixes", validateBody(FixNoteSchema), async (req, res, next) => {
  try {
    const env = loadEnv();
    const incidentId = parseUuid(req.params.id, "incident");
    const fix = await addIncidentFix(env, incidentId, req.user, req.body.note);
    await recordAuditEvent(env, {
      projectId: fix.projectId || null,
      actorUserId: req.user.id,
      actorEmail: req.user.email,
      action: "playbook.saved",
      resourceType: "incident_fix",
      resourceId: fix.id || incidentId,
      summary: "Saved fix note to incident & playbook"
    });
    res.status(201).json({ fix });
  } catch (err) {
    next(err);
  }
});

incidentsRouter.get("/projects/:id/failed-jobs", async (req, res, next) => {
  try {
    const projectId = parseUuid(req.params.id, "project");
    const jobs = await getProjectFailedJobs(loadEnv(), projectId, req.user.id);
    res.status(200).json({ jobs });
  } catch (err) {
    next(err);
  }
});

incidentsRouter.post("/projects/:id/failed-jobs/:jobId/retry", async (req, res, next) => {
  try {
    const projectId = parseUuid(req.params.id, "project");
    const jobId = parseUuid(req.params.jobId, "job");
    const retried = await retryProjectFailedJob(loadEnv(), projectId, req.user.id, jobId);
    res.status(202).json({ retried });
  } catch (err) {
    next(err);
  }
});
