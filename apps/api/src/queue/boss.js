import { PgBoss } from "pg-boss";
import { hasUsableDatabaseUrl } from "../config/env.js";
import { HttpError } from "../middleware/errorHandler.js";

export const INGEST_QUEUE = "ingest-events";
export const INGEST_DLQ = "ingest-events-dlq";
export const UPLOAD_QUEUE = "process-upload";
export const CLEANUP_QUEUE = "retention-cleanup";

let bossInstance = null;
let startPromise = null;

export async function getStartedBoss(env, { isWorker = false } = {}) {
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
    const runMaint = isWorker || env.RUN_WORKER;
    const boss = new PgBoss({
      connectionString: env.DATABASE_URL.trim(),
      max: runMaint ? 2 : 1,
      supervise: runMaint,
      schedule: runMaint
    });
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

async function sendWithReconnect(env, queueName, payload, options) {
  try {
    const boss = await getStartedBoss(env);
    return await boss.send(queueName, payload, options);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (!/connection|terminated|timeout|ECONNRESET|ETIMEDOUT/i.test(msg)) {
      throw err;
    }
    await stopBoss().catch(() => {});
    const freshBoss = await getStartedBoss(env);
    return freshBoss.send(queueName, payload, options);
  }
}

export async function sendIngestBatch(env, payload) {
  return sendWithReconnect(env, INGEST_QUEUE, payload, {
    retryLimit: 3,
    retryDelay: 5,
    retryBackoff: true,
    deadLetter: INGEST_DLQ
  });
}

export async function sendUploadJob(env, payload) {
  return sendWithReconnect(env, UPLOAD_QUEUE, payload, {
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
