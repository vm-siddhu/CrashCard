import { Router } from "express";
import { z } from "zod";
import { loadEnv } from "../config/env.js";
import { HttpError } from "../middleware/errorHandler.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { projectsRateLimiter } from "../middleware/rateLimit.js";
import { validateBody } from "../middleware/validate.js";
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
    const project = await createUserProject(loadEnv(), req.body.name, req.user.id);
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
    const projectId = parseUuid(req.params.id, "project");
    const created = await createProjectKey(loadEnv(), projectId, req.user.id, req.body.label);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

projectsRouter.delete("/:id/keys/:keyId", async (req, res, next) => {
  try {
    const projectId = parseUuid(req.params.id, "project");
    const keyId = parseUuid(req.params.keyId, "key");
    const revoked = await revokeProjectKey(loadEnv(), projectId, req.user.id, keyId);
    res.status(200).json({ revoked });
  } catch (err) {
    next(err);
  }
});

projectsRouter.delete("/:id/keys", validateBody(RevokeKeyBodySchema), async (req, res, next) => {
  try {
    const projectId = parseUuid(req.params.id, "project");
    const revoked = await revokeProjectKey(loadEnv(), projectId, req.user.id, req.body.keyId);
    res.status(200).json({ revoked });
  } catch (err) {
    next(err);
  }
});
