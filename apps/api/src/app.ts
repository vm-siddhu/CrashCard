import cors from "cors";
import express from "express";
import helmet from "helmet";
import { loadEnv } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { authRouter } from "./routes/auth.js";
import { analyzeRouter } from "./routes/analyze.js";
import { alertsRouter } from "./routes/alerts.js";
import { auditRouter } from "./routes/audit.js";
import { benchmarksRouter } from "./routes/benchmarks.js";
import { cardsRouter } from "./routes/cards.js";
import { healthRouter } from "./routes/health.js";
import { incidentsRouter } from "./routes/incidents.js";
import { ingestRouter } from "./routes/ingest.js";
import { memoryRouter } from "./routes/memory.js";
import { overviewRouter } from "./routes/overview.js";
import { projectsRouter } from "./routes/projects.js";
import { releasesRouter } from "./routes/releases.js";
import { uploadsRouter } from "./routes/uploads.js";

export function createApp(): express.Express {
  const env = loadEnv();
  const app = express();

  const allowedOrigins = env.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter((origin) => origin.length > 0);

  app.use(helmet());
  app.use(
    cors({
      origin: allowedOrigins.length <= 1 ? (allowedOrigins[0] ?? "*") : allowedOrigins
    })
  );
  app.use(express.json({ limit: "256kb" }));

  app.use("/api", healthRouter);
  app.use("/api", benchmarksRouter);
  app.use("/api", overviewRouter);
  app.use("/api", alertsRouter);
  app.use("/api", auditRouter);
  app.use("/api", analyzeRouter);
  app.use("/api", cardsRouter);
  app.use("/api", memoryRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/projects", projectsRouter);
  app.use("/api/ingest", ingestRouter);
  app.use("/api/ingest", releasesRouter);
  app.use("/api", incidentsRouter);
  app.use("/api", uploadsRouter);

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: "Endpoint not found."
      }
    });
  });

  app.use(errorHandler);
  return app;
}

export const app = createApp();
