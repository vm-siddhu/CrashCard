import { getCoreReadyMessage } from "@crashcard/core";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { loadEnv } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { analyzeRouter } from "./routes/analyze.js";
import { cardsRouter } from "./routes/cards.js";
import { healthRouter } from "./routes/health.js";
import { memoryRouter } from "./routes/memory.js";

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
app.use("/api", analyzeRouter);
app.use("/api", cardsRouter);
app.use("/api", memoryRouter);

app.use((_req, res) => {
  res.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: "Endpoint not found."
    }
  });
});

app.use(errorHandler);

app.listen(env.PORT, () => {
  console.log(getCoreReadyMessage("apps/api"));
  console.log(`CrashCard API listening on http://localhost:${env.PORT}`);
});
