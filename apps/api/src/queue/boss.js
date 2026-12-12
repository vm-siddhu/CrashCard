import { PgBoss } from "pg-boss";
import { hasUsableDatabaseUrl } from "../config/env.js";
import { HttpError } from "../middleware/errorHandler.js";

export const INGEST_QUEUE = "ingest-events";
export const INGEST_DLQ = "ingest-events-dlq";
export const UPLOAD_QUEUE = "process-upload";
export const CLEANUP_QUEUE = "retention-cleanup";

let bossInstance = null;
let startPromise = null;

export async function getStartedBoss(env) {
  if (!hasUsableDatabaseUrl(env) || !env.DATABASE_URL) {
    throw new HttpError(
      503,
      "QUEUE_NOT_CONFIGURED",
      "DATABASE_URL is required for background ingest queueing."
    );
  }

  if (bossInstance) return bossInstance;
  if (startPromise) return startPromise;

  startPromise = (async () => {
    const boss = new PgBoss(env.DATABASE_URL.trim());
    boss.on("error", (err) => {
      console.error("Queue error:", err instanceof Error ? err.message : "Unknown queue error");
    });

    await boss.start();
    await boss.createQueue(INGEST_DLQ);
    await boss.createQueue(INGEST_QUEUE, {
      retryLimit: 3,
      retryDelay: 5,
      retryBackoff: true,
      deadLetter: INGEST_DLQ
    });
    await boss.createQueue(UPLOAD_QUEUE, {
      retryLimit: 2,
      retryDelay: 10,
      retryBackoff: true
    });
    await boss.createQueue(CLEANUP_QUEUE);

    bossInstance = boss;
    return boss;
  })().finally(() => {
    startPromise = null;
  });

  return startPromise;
}

export async function sendIngestBatch(env, payload) {
  const boss = await getStartedBoss(env);
  return boss.send(INGEST_QUEUE, payload, {
    retryLimit: 3,
    retryDelay: 5,
    retryBackoff: true,
    deadLetter: INGEST_DLQ
  });
}

export async function sendUploadJob(env, payload) {
  const boss = await getStartedBoss(env);
  return boss.send(UPLOAD_QUEUE, payload, {
    retryLimit: 2,
    retryDelay: 10,
    retryBackoff: true
  });
}

export async function stopBoss() {
  if (!bossInstance) return;
  const active = bossInstance;
  bossInstance = null;
  await active.stop();
}
