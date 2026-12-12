import { loadEnv } from "../config/env.js";
import { findActiveKeyByHash } from "../db/ingestDb.js";
import { hashIngestKey } from "../services/projectsService.js";
import { HttpError } from "./errorHandler.js";

function extractIngestKey(req) {
  const headerKey = (req.header("x-ingest-key") || "").trim();
  if (headerKey) return headerKey;

  const authHeader = (req.header("authorization") || "").trim();
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  return match?.[1]?.trim() || "";
}

export async function requireIngestKey(req, _res, next) {
  try {
    const rawKey = extractIngestKey(req);
    if (!rawKey || !rawKey.startsWith("cc_live_")) {
      throw new HttpError(401, "INVALID_INGEST_KEY", "Valid ingest key is required.");
    }

    const match = await findActiveKeyByHash(loadEnv(), hashIngestKey(rawKey));
    if (!match) {
      throw new HttpError(401, "INVALID_INGEST_KEY", "Invalid or revoked ingest key.");
    }

    req.ingestProject = match;
    next();
  } catch (err) {
    next(err);
  }
}
