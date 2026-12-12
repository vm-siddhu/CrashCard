import { getCoreReadyMessage } from "@crashcard/core";
import { loadEnv } from "./config/env.js";

function startWorker() {
  const env = loadEnv();
  const readyMessage = getCoreReadyMessage("apps/api worker");
  console.log(readyMessage);
  console.log(`Worker stub started (NODE_ENV=${env.NODE_ENV}); queue handlers arrive in Phase 4.`);

  // Keep the worker process alive until Phase 4 attaches pg-boss handlers.
  const heartbeat = setInterval(() => {
    // Heartbeat interval intentionally silent to avoid log noise.
  }, 30_000);

  function shutdown(signal) {
    clearInterval(heartbeat);
    console.log(`Worker received ${signal}, shutting down cleanly.`);
    process.exit(0);
  }

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

startWorker();
