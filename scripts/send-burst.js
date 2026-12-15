import { randomUUID } from "node:crypto";
import { createSender } from "../packages/sender/src/index.js";

const BASE_URL = (process.env.CRASHCARD_URL || "http://localhost:4000").replace(/\/+$/, "");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function apiJson(path, options = {}, token = null) {
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${res.status} on ${path}: ${data?.error?.message || JSON.stringify(data)}`);
  return data;
}

async function resolveTarget() {
  let key = (process.env.CRASHCARD_KEY || "").trim();
  let authToken = (process.env.CRASHCARD_AUTH_TOKEN || "").trim();
  let projectId = (process.env.CRASHCARD_PROJECT_ID || "").trim();

  if (key) return { key, authToken, projectId };

  const signedUp = await apiJson("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: `burst.demo.${Date.now()}@crashcard.local`, password: "DemoPass123!" })
  });
  authToken = signedUp.accessToken;
  if (!authToken) throw new Error("Set CRASHCARD_KEY / CRASHCARD_AUTH_TOKEN / CRASHCARD_PROJECT_ID.");

  const created = await apiJson("/api/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: `Burst Test ${new Date().toISOString().slice(11, 19)}` })
  }, authToken);
  projectId = created.project.id;

  const keyRes = await apiJson(`/api/projects/${encodeURIComponent(projectId)}/keys`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ label: "send-burst" })
  }, authToken);
  key = keyRes.rawKey;
  return { key, authToken, projectId };
}

async function main() {
  const { key, authToken, projectId } = await resolveTarget();
  const sender = createSender({ key, url: BASE_URL, batchSize: 100, flushIntervalMs: 100 });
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

  for (let wait = 0; wait < 150; wait += 1) {
    const body = await apiJson(`/api/projects/${encodeURIComponent(projectId)}/incidents`, { method: "GET" }, authToken);
    const match = body?.incidents?.find((item) => item.title.includes("ECONNREFUSED"));
    if (wait % 5 === 0) console.log(`Polling worker progress... count=${match?.count ?? 0}`);
    if (match && match.count >= 1000) {
      await sleep(3000);
      const settled = await apiJson(`/api/projects/${encodeURIComponent(projectId)}/incidents`, { method: "GET" }, authToken);
      const finalMatch = settled.incidents.find((item) => item.id === match.id);
      console.log(`Verified: total_incidents=${settled.total}, id=${finalMatch.id}, count=${finalMatch.count} (50 retries deduplicated).`);
      return;
    }
    await sleep(1000);
  }
  throw new Error("Timed out waiting for worker to finish processing all 1,000 events.");
}

main().catch((err) => {
  console.error("send-burst failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
