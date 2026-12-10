import { MAX_CARD_PAYLOAD_BYTES, type CardPayload } from "@crashcard/core";
import { Router } from "express";
import { z } from "zod";
import { loadEnv } from "../config/env.js";
import { createCardRateLimiter } from "../middleware/rateLimit.js";
import { validateBody } from "../middleware/validate.js";
import { CardPayloadSchema } from "../schemas/crashcard.js";
import {
  cleanupExpiredDebugCards,
  createDebugCard,
  deleteDebugCardByToken,
  getActiveDebugCard,
  sha256Hex,
  timingSafeHexEquals
} from "../services/cardsRepo.js";

const CARD_ID_REGEX = /^[A-Za-z0-9_-]{16,64}$/;

const CreateCardRequestSchema = z.object({
  payload: CardPayloadSchema,
  redactionSummary: z.record(z.string().max(64), z.number().int().nonnegative()),
  expiresInDays: z.union([z.literal(1), z.literal(7), z.literal(30)]).default(7)
});

type CreateCardRequestBody = z.infer<typeof CreateCardRequestSchema>;

export const cardsRouter = Router();

cardsRouter.post(
  "/cards",
  createCardRateLimiter,
  validateBody(CreateCardRequestSchema),
  async (req, res, next) => {
    try {
      const env = loadEnv();
      const body = req.body as CreateCardRequestBody;
      const payloadBytes = Buffer.byteLength(JSON.stringify(body.payload), "utf8");

      if (payloadBytes > MAX_CARD_PAYLOAD_BYTES) {
        res.status(413).json({
          error: {
            code: "PAYLOAD_TOO_LARGE",
            message: "Debug card payload exceeds the 100 KB limit."
          }
        });
        return;
      }

      const created = await createDebugCard(
        env,
        body.payload as CardPayload,
        body.redactionSummary,
        body.expiresInDays
      );

      const primaryOrigin =
        env.CORS_ORIGIN.split(",")[0]?.trim().replace(/\/+$/, "") || "http://localhost:5173";

      res.status(201).json({
        id: created.id,
        url: `${primaryOrigin}/c/${created.id}`,
        deleteToken: created.deleteToken,
        expiresAt: created.expiresAt
      });
    } catch (err: unknown) {
      next(err);
    }
  }
);

cardsRouter.get("/cards/:id", async (req, res, next) => {
  res.set({
    "X-Robots-Tag": "noindex",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store"
  });

  try {
    const cardId = req.params["id"];
    if (!cardId || !CARD_ID_REGEX.test(cardId)) {
      res.status(404).json({
        error: {
          code: "CARD_NOT_FOUND",
          message: "Debug card not found or has expired."
        }
      });
      return;
    }

    const env = loadEnv();
    const card = await getActiveDebugCard(env, cardId);
    if (!card) {
      res.status(404).json({
        error: {
          code: "CARD_NOT_FOUND",
          message: "Debug card not found or has expired."
        }
      });
      return;
    }

    res.status(200).json(card);
  } catch (err: unknown) {
    next(err);
  }
});

cardsRouter.delete("/cards/:id", async (req, res, next) => {
  try {
    const cardId = req.params["id"];
    const deleteToken = req.header("X-Delete-Token")?.trim();

    if (!deleteToken) {
      res.status(401).json({
        error: {
          code: "MISSING_DELETE_TOKEN",
          message: "X-Delete-Token header is required."
        }
      });
      return;
    }

    if (!cardId || !CARD_ID_REGEX.test(cardId)) {
      res.status(404).json({
        error: {
          code: "CARD_NOT_FOUND",
          message: "Debug card not found or has expired."
        }
      });
      return;
    }

    const env = loadEnv();
    const outcome = await deleteDebugCardByToken(env, cardId, deleteToken);

    if (outcome === "not_found") {
      res.status(404).json({
        error: {
          code: "CARD_NOT_FOUND",
          message: "Debug card not found or has expired."
        }
      });
      return;
    }

    if (outcome === "invalid_token") {
      res.status(403).json({
        error: {
          code: "INVALID_DELETE_TOKEN",
          message: "Invalid delete token."
        }
      });
      return;
    }

    res.status(200).json({ deleted: true });
  } catch (err: unknown) {
    next(err);
  }
});

cardsRouter.post("/internal/cleanup", async (req, res, next) => {
  try {
    const env = loadEnv();
    const expectedSecret = env.CLEANUP_SECRET?.trim();
    if (!expectedSecret) {
      res.status(503).json({
        error: {
          code: "CLEANUP_NOT_CONFIGURED",
          message: "Cleanup secret is not configured on the server."
        }
      });
      return;
    }

    const providedSecret = req.header("X-Cleanup-Secret")?.trim();
    if (
      !providedSecret ||
      !timingSafeHexEquals(sha256Hex(providedSecret), sha256Hex(expectedSecret))
    ) {
      res.status(403).json({
        error: {
          code: "FORBIDDEN",
          message: "Invalid cleanup secret."
        }
      });
      return;
    }

    const deletedExpiredCards = await cleanupExpiredDebugCards(env);
    res.status(200).json({ deletedExpiredCards });
  } catch (err: unknown) {
    next(err);
  }
});
