import path from "node:path";
import { fileURLToPath } from "node:url";
import { getCoreReadyMessage } from "@crashcard/core";
import { hasUsableDatabaseUrl, loadEnv } from "./config/env.js";
import { CLEANUP_QUEUE, getStartedBoss, INGEST_DLQ, INGEST_QUEUE, UPLOAD_QUEUE, stopBoss } from "./queue/boss.js";
import { processIngestJob, recordDeadLetterJob } from "./queue/ingestHandler.js";
import { processUploadJob } from "./queue/uploadHandler.js";
import { cleanupStaleUploadsAndEvents } from "./services/uploadsService.js";

export async function startQueueWorker(env = loadEnv()) {
  if (!hasUsableDatabaseUrl(env)) {
    console.warn("DATABASE_URL is not configured; queue worker is idle.");
    return null;
  }

  const boss = await getStartedBoss(env, { isWorker: true });
  await boss.work(INGEST_QUEUE, { batchSize: 1 }, async (jobs) => {
    for (const job of jobs) {
      await processIngestJob(env, job);
    }
  });

  await boss.work(INGEST_DLQ, { batchSize: 1 }, async (jobs) => {
    for (const job of jobs) {
      await recordDeadLetterJob(env, job);
    }
  });

  await boss.work(UPLOAD_QUEUE, { batchSize: 1 }, async (jobs) => {
    for (const job of jobs) {
      await processUploadJob(env, job);
    }
  });

  await boss.schedule(CLEANUP_QUEUE, "0 * * * *", {}, { tz: "UTC" });
  await boss.work(CLEANUP_QUEUE, { batchSize: 1 }, async () => {
    await cleanupStaleUploadsAndEvents(env);
  });

  console.log("CrashCard queue worker listening on ingest-events, process-upload, and hourly retention-cleanup.");
  return boss;
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  const env = loadEnv();
  console.log(getCoreReadyMessage("apps/api worker"));
  let keepAlive = null;

  startQueueWorker(env)
    .then((boss) => {
      if (!boss) {
        keepAlive = setInterval(() => {}, 30_000);
      }
    })
    .catch((err) => {
      console.error("Worker startup failed:", err instanceof Error ? err.message : "Unknown error");
      process.exit(1);
    });

  async function shutdown(signal) {
    if (keepAlive) clearInterval(keepAlive);
    console.log(`Worker received ${signal}, shutting down cleanly.`);
    await stopBoss().catch(() => {});
    process.exit(0);
  }

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}
