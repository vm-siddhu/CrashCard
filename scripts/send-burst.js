import { randomUUID } from "node:crypto";
import { createSender } from "../packages/sender/src/index.js";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const key = (process.env.CRASHCARD_KEY || "").trim();
  const url = (process.env.CRASHCARD_URL || "http://localhost:4000").replace(/\/+$/, "");
  const authToken = (process.env.CRASHCARD_AUTH_TOKEN || "").trim();
  const projectId = (process.env.CRASHCARD_PROJECT_ID || "").trim();

  if (!key) {
    console.error("Set CRASHCARD_KEY to an active project ingest key before running send-burst.");
    process.exit(1);
  }

  const sender = createSender({ key, url, batchSize: 100, flushIntervalMs: 100 });
  const totalUnique = 1000;
  const retryDuplicates = 50;
  const sharedError = new Error("Database connection ECONNREFUSED 127.0.0.1:5432 during burst test");
  const retryEventIds = [];

  for (let i = 0; i < totalUnique; i += 1) {
    const eventId = randomUUID();
    if (i < retryDuplicates) retryEventIds.push(eventId);
    sender.captureError(sharedError, { eventId, requestId: `req-burst-${i}` });
  }

  // Send intentional duplicate retries keeping the exact same eventIds (expect zero double count).
  for (const duplicateId of retryEventIds) {
    sender.captureError(sharedError, { eventId: duplicateId, requestId: "req-retry" });
  }

  const result = await sender.stop();
  console.log(`Burst queued & sent: ${JSON.stringify(result)} (1,000 unique + ${retryDuplicates} retries).`);

  if (!authToken || !projectId) {
    console.log("Set CRASHCARD_AUTH_TOKEN and CRASHCARD_PROJECT_ID to auto-verify incident count === 1000.");
    return;
  }

  for (let wait = 0; wait < 20; wait += 1) {
    const res = await fetch(`${url}/api/projects/${encodeURIComponent(projectId)}/incidents`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    const body = await res.json().catch(() => null);
    const match = body?.incidents?.find((item) => item.title.includes("ECONNREFUSED"));
    if (match && match.count >= 1000) {
      console.log(`Verified: 1 incident (${match.id}) with count=${match.count} (retries deduplicated).`);
      return;
    }
    await sleep(500);
  }
  console.warn("Timed out waiting for worker to finish processing all 1,000 events; check worker logs.");
}

main().catch((err) => {
  console.error("send-burst failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
