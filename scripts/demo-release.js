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

async function resolveAuthAndProject() {
  let token = (process.env.CRASHCARD_AUTH_TOKEN || "").trim();
  let projectId = (process.env.CRASHCARD_PROJECT_ID || "").trim();
  let ingestKey = (process.env.CRASHCARD_KEY || "").trim();

  if (!token) {
    const email = (process.env.CRASHCARD_EMAIL || "").trim();
    const password = (process.env.CRASHCARD_PASSWORD || "").trim();
    if (email && password) {
      const signedIn = await apiJson("/api/auth/signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });
      token = signedIn.accessToken;
    } else {
      const signedUp = await apiJson("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: `phase5.demo.${Date.now()}@crashcard.local`, password: "DemoPass123!" })
      });
      if (!signedUp.accessToken) {
        throw new Error("Email confirmation enabled; set CRASHCARD_EMAIL and CRASHCARD_PASSWORD.");
      }
      token = signedUp.accessToken;
    }
  }

  if (!projectId) {
    const created = await apiJson("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: `Phase5 Release Demo ${new Date().toISOString().slice(11, 19)}` })
    }, token);
    projectId = created.project.id;
  }

  if (!ingestKey) {
    const keyRes = await apiJson(`/api/projects/${encodeURIComponent(projectId)}/keys`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: "demo-release" })
    }, token);
    ingestKey = keyRes.rawKey;
  }

  return { token, projectId, ingestKey };
}

function makeError(message, stackLine) {
  const err = new Error(message);
  err.stack = `Error: ${message}\n    at ${stackLine}`;
  return err;
}

async function main() {
  const { token, projectId, ingestKey } = await resolveAuthAndProject();
  const version = `v2.5.0-demo-${Date.now().toString().slice(-4)}`;
  const deployedAt = new Date(Date.now() - 5000).toISOString();

  const rel = await apiJson("/api/ingest/releases", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Ingest-Key": ingestKey },
    body: JSON.stringify({
      version,
      commitSha: "a1b2c3d4e5f6",
      changedFiles: ["src/services/checkoutService.js", "src/db/pool.js"],
      deployedAt
    })
  });
  console.log(`Recorded release: ${rel.release.version} (${rel.release.id})`);

  const sender = createSender({ key: ingestKey, url: BASE_URL, release: version, batchSize: 10, flushIntervalMs: 100 });
  sender.captureError(makeError("TypeError: Cannot read properties of undefined (reading 'total')", "calculateTotal (src/services/checkoutService.js:42:11)"), {
    requestId: "req-checkout-1",
    occurredAt: new Date().toISOString()
  });
  sender.captureError(makeError("CustomBannerError: footer promo slot collapsed", "renderBanner (src/ui/footerBanner.js:18:5)"), {
    requestId: "req-footer-2",
    occurredAt: new Date(Date.now() + 2000).toISOString()
  });
  console.log(`Sent events via sender: ${JSON.stringify(await sender.stop())}`);

  let matched = [];
  for (let i = 0; i < 30; i += 1) {
    const list = await apiJson(`/api/projects/${encodeURIComponent(projectId)}/incidents`, { method: "GET" }, token);
    const inc1 = list.incidents.find((item) => item.title.includes("TypeError: Cannot read properties"));
    const inc2 = list.incidents.find((item) => item.title.includes("CustomBannerError"));
    if (inc1 && inc2) { matched = [inc1, inc2]; break; }
    await sleep(500);
  }
  if (matched.length < 2) throw new Error("Timed out waiting for worker to process both demo incidents.");

  for (const inc of matched) {
    const detail = await apiJson(`/api/incidents/${encodeURIComponent(inc.id)}`, { method: "GET" }, token);
    console.log(`\n=== ${detail.incident.title} ===`);
    console.log(`Release: ${detail.release ? `${detail.release.version} (${detail.release.deployedAt})` : "none"}`);
    console.log(`Label:   ${detail.evidence.strength}`);
    for (const item of detail.evidence.items) {
      console.log(`  - [${item.matched ? "MATCH" : "MISS "}] ${item.kind}: ${item.summary}`);
      for (const line of item.lines || []) console.log(`      line: ${line}`);
    }
  }
}

main().catch((err) => {
  console.error("demo-release failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
