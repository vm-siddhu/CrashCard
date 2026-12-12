import { Router } from "express";
import { z } from "zod";
import { loadEnv } from "../config/env.js";
import { HttpError } from "../middleware/errorHandler.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { projectsRateLimiter } from "../middleware/rateLimit.js";
import { validateBody } from "../middleware/validate.js";
import { recordAuditEvent } from "../services/auditService.js";
import {
  createProjectKey,
  createUserProject,
  getProjectKeys,
  getUserProjects,
  revokeProjectKey
} from "../services/projectsService.js";

const CreateProjectSchema = z.object({
  name: z.string().trim().min(1, "Project name is required.").max(80)
});

const CreateKeySchema = z.object({
  label: z.string().trim().min(1).max(60).default("default")
});

const RevokeKeyBodySchema = z.object({
  keyId: z.string().uuid()
});

const UuidParamSchema = z.string().uuid();

function parseUuid(value, label) {
  const parsed = UuidParamSchema.safeParse(value);
  if (!parsed.success) {
    throw new HttpError(400, "INVALID_ID", `Invalid ${label} ID.`);
  }
  return parsed.data;
}

export const projectsRouter = Router();
projectsRouter.use(requireAuth, projectsRateLimiter);

projectsRouter.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

projectsRouter.get("/", async (req, res, next) => {
  try {
    const projects = await getUserProjects(loadEnv(), req.user.id);
    res.status(200).json({ projects });
  } catch (err) {
    next(err);
  }
});

projectsRouter.post("/", validateBody(CreateProjectSchema), async (req, res, next) => {
  try {
    const env = loadEnv();
    const project = await createUserProject(env, req.body.name, req.user.id);
    await recordAuditEvent(env, {
      projectId: project.id,
      actorUserId: req.user.id,
      actorEmail: req.user.email,
      action: "project.created",
      resourceType: "project",
      resourceId: project.id,
      summary: `Created project "${project.name}"`
    });
    res.status(201).json({ project });
  } catch (err) {
    next(err);
  }
});

projectsRouter.get("/:id/keys", async (req, res, next) => {
  try {
    const projectId = parseUuid(req.params.id, "project");
    const keys = await getProjectKeys(loadEnv(), projectId, req.user.id);
    res.status(200).json({ keys });
  } catch (err) {
    next(err);
  }
});

projectsRouter.post("/:id/keys", validateBody(CreateKeySchema), async (req, res, next) => {
  try {
    const env = loadEnv();
    const projectId = parseUuid(req.params.id, "project");
    const created = await createProjectKey(env, projectId, req.user.id, req.body.label);
    await recordAuditEvent(env, {
      projectId,
      actorUserId: req.user.id,
      actorEmail: req.user.email,
      action: "api_key.created",
      resourceType: "api_key",
      resourceId: created.key.id,
      summary: `Created API key "${created.key.label}" (${created.key.keyPrefix}...)`,
      metadata: { keyPrefix: created.key.keyPrefix, label: created.key.label }
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

projectsRouter.delete("/:id/keys/:keyId", async (req, res, next) => {
  try {
    const env = loadEnv();
    const projectId = parseUuid(req.params.id, "project");
    const keyId = parseUuid(req.params.keyId, "key");
    const revoked = await revokeProjectKey(env, projectId, req.user.id, keyId);
    await recordAuditEvent(env, {
      projectId,
      actorUserId: req.user.id,
      actorEmail: req.user.email,
      action: "api_key.revoked",
      resourceType: "api_key",
      resourceId: keyId,
      summary: "Revoked API key"
    });
    res.status(200).json({ revoked });
  } catch (err) {
    next(err);
  }
});

projectsRouter.delete("/:id/keys", validateBody(RevokeKeyBodySchema), async (req, res, next) => {
  try {
    const env = loadEnv();
    const projectId = parseUuid(req.params.id, "project");
    const revoked = await revokeProjectKey(env, projectId, req.user.id, req.body.keyId);
    await recordAuditEvent(env, {
      projectId,
      actorUserId: req.user.id,
      actorEmail: req.user.email,
      action: "api_key.revoked",
      resourceType: "api_key",
      resourceId: req.body.keyId,
      summary: "Revoked API key"
    });
    res.status(200).json({ revoked });
  } catch (err) {
    next(err);
  }
});
