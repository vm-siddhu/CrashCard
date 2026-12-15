import { Router } from "express";
import { z } from "zod";
import { loadEnv } from "../config/env.js";
import { requireIngestKey } from "../middleware/requireIngestKey.js";
import { validateBody } from "../middleware/validate.js";
import { recordProjectRelease } from "../services/releasesService.js";

const ReleaseSchema = z.object({
  version: z.string().trim().min(1, "Release version is required.").max(120),
  commitSha: z.string().trim().max(80).optional(),
  changedFiles: z.array(z.string().trim().min(1).max(300)).max(200).optional(),
  deployedAt: z.string().datetime({ offset: true }).optional()
});

export const releasesRouter = Router();

releasesRouter.post("/releases", requireIngestKey, validateBody(ReleaseSchema), async (req, res, next) => {
  try {
    const release = await recordProjectRelease(loadEnv(), req.ingestProject.projectId, req.body);
    res.status(201).json({ release });
  } catch (err) {
    next(err);
  }
});
