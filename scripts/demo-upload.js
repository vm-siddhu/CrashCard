import { gzipSync } from "node:zlib";
import { createClient } from "@supabase/supabase-js";
import { scrub } from "../packages/core/src/index.ts";

const BASE_URL = (process.env.CRASHCARD_URL || "http://localhost:4000").replace(/\/+$/, "");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const FAKE_TOKEN = ["sk", "live", "demoUpload999888777666555444"].join("_");
const FAKE_KEY_MARKER = "FAKE_DEMO_PEM_SECRET_BODY_ABC123XYZ";

async function apiJson(path, options = {}, token = null) {
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${res.status} on ${path}: ${data?.error?.message || JSON.stringify(data)}`);
  return data;
}

function generateLargeLogParts() {
  const infoBlock = Array.from({ length: 180 }, (_, idx) =>
    `2026-12-12T10:00:${String(idx % 60).padStart(2, "0")}.000Z INFO request completed path=/api/items/${idx} status=200`
  ).join("\n");
  const crashOne = [
    `2026-12-12T10:05:01.100Z ERROR Database connection refused ECONNREFUSED 10.0.4.22:5432 token=${FAKE_TOKEN}`,
    "    at connectPool (src/db/pool.js:44:9)",
    "    at async handleOrder (src/routes/orders.js:19:5)"
  ].join("\n");
  const pemBlock = [
    "2026-12-12T10:05:02.000Z ERROR Failed TLS key load near certificate:",
    "-----BEGIN RSA PRIVATE KEY-----",
    FAKE_KEY_MARKER,
    "MIIEowIBAAKCAQEA0Z8demoFakeKeyLineTwo999888777666",
    "-----END RSA PRIVATE KEY-----"
  ].join("\n");

  const part1 = `${Array(22).fill(infoBlock).join("\n")}\n${crashOne}\n${pemBlock}`;
  const part2 = `${Array(22).fill(infoBlock).join("\n")}\n${crashOne}\n2026-12-12T10:06:10.000Z ERROR TypeError: Cannot read properties of undefined (reading 'id')\n    at renderCard (src/ui/card.js:12:4)`;
  return [part1, part2];
}

async function resolveSessionProject() {
  const signedUp = await apiJson("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: `phase6.upload.${Date.now()}@crashcard.local`, password: "DemoPass123!" })
  });
  if (!signedUp.accessToken) throw new Error("Signup did not return accessToken.");
  const created = await apiJson("/api/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: `Phase6 Upload Demo ${new Date().toISOString().slice(11, 19)}` })
  }, signedUp.accessToken);
  return { token: signedUp.accessToken, projectId: created.project.id };
}

async function main() {
  const { token, projectId } = await resolveSessionProject();
  const rawParts = generateLargeLogParts();
  const totalBytes = rawParts.reduce((sum, p) => sum + Buffer.byteLength(p, "utf8"), 0);
  console.log(`Generated ${rawParts.length} log parts (${(totalBytes / (1024 * 1024)).toFixed(2)} MB total) containing planted fake secrets.`);

  const started = await apiJson("/api/uploads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectId, totalParts: rawParts.length, fileSizeBytes: totalBytes })
  }, token);

  for (let i = 0; i < rawParts.length; i += 1) {
    const scrubbed = scrub(rawParts[i]);
    if (scrubbed.text.includes(FAKE_TOKEN) || scrubbed.text.includes(FAKE_KEY_MARKER)) {
      throw new Error("Client scrub left planted secret unmasked!");
    }
    const gz = gzipSync(Buffer.from(scrubbed.text, "utf8"));
    const putRes = await fetch(started.parts[i].signedUrl, {
      method: "PUT",
      headers: { "Content-Type": "application/gzip" },
      body: gz
    });
    if (!putRes.ok) throw new Error(`Signed PUT failed on part ${i}: ${putRes.status}`);
  }

  await apiJson(`/api/uploads/${started.uploadId}/complete`, { method: "POST" }, token);
  let statusRow = null;
  for (let i = 0; i < 30; i += 1) {
    await sleep(1000);
    const polled = await apiJson(`/api/uploads/${started.uploadId}`, { method: "GET" }, token);
    statusRow = polled.upload;
    if (statusRow.status === "completed" || statusRow.status === "failed") break;
  }
  console.log("Upload job final status:", JSON.stringify(statusRow));
  if (statusRow?.status !== "completed") throw new Error("Upload did not complete cleanly.");

  const incidentsRes = await apiJson(`/api/projects/${projectId}/incidents`, { method: "GET" }, token);
  console.log(`Incidents created (${incidentsRes.total}):`);
  for (const inc of incidentsRes.incidents) {
    const detail = await apiJson(`/api/incidents/${inc.id}`, { method: "GET" }, token);
    const dumped = JSON.stringify(detail);
    if (dumped.includes(FAKE_TOKEN) || dumped.includes(FAKE_KEY_MARKER)) {
      throw new Error("Planted secret found in persisted incident/event payload!");
    }
    console.log(` - ${inc.severity} count=${inc.count} title=${inc.title}`);
  }

  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const { data: leftover } = await sb.storage.from("crash-uploads").list(`${projectId}/${started.uploadId}`);
    console.log("Remaining objects in storage for uploadId:", (leftover || []).length);
    if ((leftover || []).length > 0) throw new Error("Expected 0 parts remaining in Storage!");
  }
  console.log("PASS: Large upload grouped incidents and scrubbed/deleted parts cleanly.");
}

main().catch((err) => { console.error("demo-upload failed:", err.message); process.exit(1); });
