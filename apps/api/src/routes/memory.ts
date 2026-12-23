import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { loadEnv } from "../config/env.js";
import { memoryRateLimiter } from "../middleware/rateLimit.js";
import { validateBody } from "../middleware/validate.js";
import { recordAuditEvent } from "../services/auditService.js";
import { verifyUserToken } from "../services/authService.js";
import {
  createFixMemory,
  deleteFixMemoryByDevice,
  listFixMemoriesByDevice,
  matchFixMemoriesByDevice,
  recordFixMemoryFeedback
} from "../services/memoryRepo.js";

const DeviceIdSchema = z
  .string()
  .trim()
  .min(8)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/);

const MemoryIdSchema = z.string().uuid();

const CreateMemorySchema = z.object({
  exactKey: z.string().trim().min(16).max(128),
  classKey: z.string().trim().max(64).nullable().optional(),
  errorTitle: z.string().trim().min(1).max(200),
  note: z.string().trim().min(1).max(200),
  projectLabel: z.string().trim().max(100).nullable().optional(),
  toolHint: z.string().trim().max(100).nullable().optional()
});

const FeedbackSchema = z.object({
  worked: z.boolean()
});

type CreateMemoryBody = z.infer<typeof CreateMemorySchema>;
type FeedbackBody = z.infer<typeof FeedbackSchema>;

function requireDeviceId(req: Request, res: Response): string | null {
  const raw = req.header("X-Device-Id");
  const parsed = DeviceIdSchema.safeParse(raw);
  if (!parsed.success) {
    res.status(400).json({
      error: {
        code: "INVALID_DEVICE_ID",
        message: "Valid X-Device-Id header is required."
      }
    });
    return null;
  }
  return parsed.data;
}

export const memoryRouter = Router();

memoryRouter.use("/memory", memoryRateLimiter, (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

memoryRouter.get("/memory/match", async (req, res, next) => {
  try {
    const deviceId = requireDeviceId(req, res);
    if (!deviceId) return;

    const exact = typeof req.query["exact"] === "string" ? req.query["exact"] : undefined;
    const classKey = typeof req.query["class"] === "string" ? req.query["class"] : undefined;

    const env = loadEnv();
    const matchResult = await matchFixMemoriesByDevice(env, deviceId, exact, classKey);
    res.status(200).json(matchResult);
  } catch (err: unknown) {
    next(err);
  }
});

memoryRouter.get("/memory", async (req, res, next) => {
  try {
    const deviceId = requireDeviceId(req, res);
    if (!deviceId) return;

    const env = loadEnv();
    const memories = await listFixMemoriesByDevice(env, deviceId);
    res.status(200).json({ memories });
  } catch (err: unknown) {
    next(err);
  }
});

memoryRouter.post("/memory", validateBody(CreateMemorySchema), async (req, res, next) => {
  try {
    const deviceId = requireDeviceId(req, res);
    if (!deviceId) return;

    const body = req.body as CreateMemoryBody;
    const env = loadEnv();
    const memory = await createFixMemory(env, {
      ownerId: deviceId,
      exactKey: body.exactKey,
      classKey: body.classKey ?? null,
      errorTitle: body.errorTitle,
      note: body.note,
      projectLabel: body.projectLabel ?? null,
      toolHint: body.toolHint ?? null
    });

    const authHeader = (req.header("authorization") || "").trim();
    const bearer = /^Bearer\s+(.+)$/i.exec(authHeader)?.[1];
    if (bearer) {
      const actor = await verifyUserToken(env, bearer).catch(() => null);
      if (actor) {
        await recordAuditEvent(env, {
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: "playbook.saved",
          resourceType: "fix_playbook",
          resourceId: memory.id,
          summary: `Saved Fix Playbook note for "${memory.errorTitle.slice(0, 80)}"`
        });
      }
    }

    res.status(201).json({ memory });
  } catch (err: unknown) {
    next(err);
  }
});

memoryRouter.patch(
  "/memory/:id/feedback",
  validateBody(FeedbackSchema),
  async (req, res, next) => {
    try {
      const deviceId = requireDeviceId(req, res);
      if (!deviceId) return;

      const parsedId = MemoryIdSchema.safeParse(req.params["id"]);
      if (!parsedId.success) {
        res.status(404).json({
          error: {
            code: "MEMORY_NOT_FOUND",
            message: "Fix memory not found."
          }
        });
        return;
      }

      const body = req.body as FeedbackBody;
      const env = loadEnv();
      const updated = await recordFixMemoryFeedback(env, deviceId, parsedId.data, body.worked);

      if (!updated) {
        res.status(404).json({
          error: {
            code: "MEMORY_NOT_FOUND",
            message: "Fix memory not found."
          }
        });
        return;
      }

      res.status(200).json({ memory: updated });
    } catch (err: unknown) {
      next(err);
    }
  }
);

memoryRouter.delete("/memory/:id", async (req, res, next) => {
  try {
    const deviceId = requireDeviceId(req, res);
    if (!deviceId) return;

    const parsedId = MemoryIdSchema.safeParse(req.params["id"]);
    if (!parsedId.success) {
      res.status(404).json({
        error: {
          code: "MEMORY_NOT_FOUND",
          message: "Fix memory not found."
        }
      });
      return;
    }

    const env = loadEnv();
    const deleted = await deleteFixMemoryByDevice(env, deviceId, parsedId.data);
    if (!deleted) {
      res.status(404).json({
        error: {
          code: "MEMORY_NOT_FOUND",
          message: "Fix memory not found."
        }
      });
      return;
    }

    res.status(200).json({ deleted: true });
  } catch (err: unknown) {
    next(err);
  }
});
