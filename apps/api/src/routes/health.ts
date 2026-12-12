import { Router } from "express";
import { hasUsableSupabaseEnv, loadEnv } from "../config/env.js";
import { getSupabaseAdminClient } from "../lib/supabase.js";

export const healthRouter = Router();

healthRouter.get("/health", (_req, res) => {
  res.status(200).json({
    ok: true,
    timestamp: new Date().toISOString()
  });
});

healthRouter.get("/ready", async (_req, res) => {
  const env = loadEnv();
  const timestamp = new Date().toISOString();

  if (!hasUsableSupabaseEnv(env)) {
    res.status(503).json({
      ok: false,
      database: "unavailable",
      timestamp,
      error: {
        code: "NOT_READY",
        message: "Database readiness check failed."
      }
    });
    return;
  }

  try {
    const supabase = getSupabaseAdminClient(env);
    const { error } = await supabase
      .from("debug_cards")
      .select("id", { head: true, count: "exact" })
      .limit(1);

    if (error) {
      res.status(503).json({
        ok: false,
        database: "unavailable",
        timestamp,
        error: {
          code: "NOT_READY",
          message: "Database readiness check failed."
        }
      });
      return;
    }

    res.status(200).json({
      ok: true,
      database: "reachable",
      timestamp
    });
  } catch {
    res.status(503).json({
      ok: false,
      database: "unavailable",
      timestamp,
      error: {
        code: "NOT_READY",
        message: "Database readiness check failed."
      }
    });
  }
});
