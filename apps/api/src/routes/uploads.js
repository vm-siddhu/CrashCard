import { Router } from "express";
import { z } from "zod";
import { loadEnv } from "../config/env.js";
import { HttpError } from "../middleware/errorHandler.js";
import { projectsRateLimiter } from "../middleware/rateLimit.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { validateBody } from "../middleware/validate.js";
import { completeUpload, getUploadStatus, startUpload } from "../services/uploadsService.js";

const StartUploadSchema = z.object({
  projectId: z.string().uuid(),
  totalParts: z.coerce.number().int().min(1).max(500),
  fileSizeBytes: z.coerce.number().int().min(1)
});

const UuidSchema = z.string().uuid();

function parseUploadId(value) {
  const parsed = UuidSchema.safeParse(value);
  if (!parsed.success) {
    throw new HttpError(400, "INVALID_ID", "Invalid upload ID.");
  }
  return parsed.data;
}

export const uploadsRouter = Router();
uploadsRouter.use(requireAuth, projectsRateLimiter);
uploadsRouter.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

uploadsRouter.post("/uploads", validateBody(StartUploadSchema), async (req, res, next) => {
  try {
    const result = await startUpload(loadEnv(), req.body.projectId, req.user.id, {
      totalParts: req.body.totalParts,
      fileSizeBytes: req.body.fileSizeBytes
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

uploadsRouter.post("/uploads/:id/complete", async (req, res, next) => {
  try {
    const uploadId = parseUploadId(req.params.id);
    const result = await completeUpload(loadEnv(), uploadId, req.user.id);
    res.status(202).json({ upload: result });
  } catch (err) {
    next(err);
  }
});

uploadsRouter.get("/uploads/:id", async (req, res, next) => {
  try {
    const uploadId = parseUploadId(req.params.id);
    const upload = await getUploadStatus(loadEnv(), uploadId, req.user.id);
    res.status(200).json({ upload });
  } catch (err) {
    next(err);
  }
});
