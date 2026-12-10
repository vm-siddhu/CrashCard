# CrashCard

**Paste a crash log. Get the root cause, with your secrets already hidden.**

CrashCard is a privacy-first crash log triage tool for students, hackathon teams, and indie developers. It scrubs secrets locally inside a browser Web Worker, separates the **initial root-cause trigger** from cascading symptom waves, generates an error-spike timeline, explains the failure with AI (with deterministic offline fallback), and lets you share expiring Debug Cards or remember past fixes.

## Live Deployment

* **Web App:** https://crashcard-c3hk.onrender.com
* **API Health:** https://crashcard.onrender.com/api/health

*(Free-tier Render services may take a few seconds to wake up on the first request.)*

---

## Architecture & Privacy Model

1. **In-Browser Web Worker (`apps/web` + `@crashcard/core`):**
   * Raw logs stay strictly in browser memory — never stored in `localStorage` or sent to the API.
   * **3-Layer Scrubber:**
     * *Layer A:* Provider API keys (AWS, GitHub, Stripe, Google, Slack, OpenAI/Anthropic, SendGrid, Twilio, npm, Telegram), JWTs, `Authorization` headers, PEM private keys, DB/HTTP URLs with credentials (preserving `localhost` / `127.0.0.1` and ports), emails, non-loopback IPs, and OS user paths.
     * *Layer B:* Sensitive key-value pairs (`password`, `secret`, `token`, `api_key`, etc.).
     * *Layer C:* High-entropy strings (`>= 20` chars, Shannon entropy `>= 4.2`) flagged as `possible` secrets, while allow-listing git SHAs, UUIDs, `sha512-` integrity hashes, bundler chunk names, version strings, and code identifiers.
   * **Review Screen:** Side-by-side Before/After plain-text highlights with click-to-unmask false positives, select-to-mask-everywhere, and an honest category-count summary badge.
   * **Domino Detector:** Multi-line JS/Python/`npm` stack grouping, signature normalization, cluster scoring, `±10`-line context extraction, cascade collapsing, ~40-bucket Recharts timeline (with line-number fallback when timestamps are missing), and **24** offline rules in `packages/core/src/knowledge/knownErrors.ts`.
2. **Shortlist-Only AI Diagnosis (`POST /api/analyze`):**
   * Sends **only** the top `1–3` scrubbed trigger candidates (`±10` lines context), top pattern summaries, `toolHint`, and `ruleConfidence`.
   * System prompt marks `<UNTRUSTED_LOG_EXCERPT>` strictly as inert data (prompt-injection defense).
   * Validates Gemini JSON output with Zod (`triggerId` and `evidenceLines` verified against sent candidates), filters dangerous commands (`rm -rf`, `git push --force`, `DROP`, `chmod -R 777`, `sudo`, `curl ... | sh`), caches by shortlist hash, enforces per-IP/global daily caps + 20s timeout + 1 retry, and falls back cleanly to `knownErrors.ts`.
3. **Expiring Debug Cards (`POST /api/cards` & `/c/:id`):**
   * Server re-runs `@crashcard/core`'s `scrub()` recursively on every string in the payload before saving to Supabase Postgres (`debug_cards` with RLS enabled and zero public policies).
   * Uses 128-bit random URL-safe IDs, SHA-256 hashed delete tokens, `1` / `7` / `30`-day expiry, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, and generic Open Graph tags.
4. **Device-Scoped Fix Memory (`POST /api/memory` & `/memory`):**
   * Web Crypto (`globalThis.crypto.subtle`) computes SHA-256 `exactKey` (keeping quoted module/identifier names) plus `classKey` while skipping low-specificity errors (`Error: undefined`, plain HTTP `500`).
   * Scoped strictly by anonymous `X-Device-Id` UUID in `localStorage`, with server-side scrubbing on 1-line notes (`<= 200` chars) and JSON export.

---

## Tech Stack

* **Monorepo:** npm workspaces (`apps/web`, `apps/api`, `packages/core`) with `"type": "module"` and strict TypeScript (`"strict": true`, zero `any`).
* **Frontend:** React 19, Vite, Tailwind CSS v4, shadcn/ui primitives, React Router, Recharts.
* **Backend:** Node.js, Express, `tsx`, Zod, `helmet`, `cors`, `express-rate-limit`.
* **Database & AI:** Supabase Postgres (`@supabase/supabase-js` in `apps/api` only), Google Gemini (`@google/genai`).

---

## Local Development Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` into `apps/api/.env` and `apps/web/.env`:
* `apps/api/.env`: `PORT`, `CORS_ORIGIN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_DAILY_GLOBAL_LIMIT`, `AI_DAILY_IP_LIMIT`, `CLEANUP_SECRET`
* `apps/web/.env`: `VITE_API_BASE_URL`

*(Create the `debug_cards` and `fix_memories` tables with RLS enabled in your Supabase SQL Editor using the schema in [PROJECT_SPEC.md](PROJECT_SPEC.md#supabase-postgres-schema-run-in-sql-editor-in-phase-0).)*

### 3. Run Locally
```bash
# Terminal 1 — API server (http://localhost:4000)
npm run dev:api

# Terminal 2 — Web app (http://localhost:5173)
npm run dev:web
```

### 4. CLI Verification & Checks
```bash
npm run typecheck
npm run lint
npm run build:web
npm run play -- samples/01-postgres-refused.log
npm run play -- --benchmark
```

---

## API Routes & Rate Limits

| Endpoint | Purpose | Protection / Limit |
| --- | --- | --- |
| `GET /api/health` | Healthcheck | Public (`200 { ok: true, timestamp }`) |
| `POST /api/analyze` | Shortlist AI diagnosis + fallback | `20` req/min per IP, daily global/IP caps, Zod + cache |
| `POST /api/cards` | Create expiring Debug Card | `10` req/hr per IP, `100 KB` cap, server re-scrub |
| `GET /api/cards/:id` | Fetch active card | `noindex`, `no-referrer`, `no-store`; unified `404` |
| `DELETE /api/cards/:id` | Delete card early | Requires `X-Delete-Token` (SHA-256 verified) |
| `POST /api/internal/cleanup` | Purge expired cards | Requires `X-Cleanup-Secret` |
| `POST /api/memory` | Save scrubbed 1-line fix note | Scoped by `X-Device-Id`, server re-scrub |
| `GET /api/memory/match` | Match `exact` then `class` | Scoped by `X-Device-Id` |
| `GET /api/memory` | List device memories | Scoped by `X-Device-Id` |
| `PATCH /api/memory/:id/feedback` | Increment `worked` / `failed` | Scoped by `X-Device-Id` |
| `DELETE /api/memory/:id` | Delete memory | Scoped by `X-Device-Id` |

---

## Real Measured Timings (`npm run play`)

Measured locally with `performance.now()` on Node.js (`@crashcard/core`):
* `samples/01-postgres-refused.log` (`1,359` bytes, `14` lines): **13.95 ms** total (`4.01 ms` scrub + `9.95 ms` analyze)
* `samples/06-node-oom-eaddrinuse.log` (`1,165` bytes, `18` lines, multi-run): **18.11 ms** total (`4.33 ms` scrub + `13.77 ms` analyze)
* Synthetic 20,000-line crash benchmark (`~1.49 MB`, `20,000` lines): **486.82 ms** total (`102.25 ms` scrub + `384.56 ms` analyze)

---

## Honest v1 Limits & Intentional Exclusions

* Automated secret scrubbing reduces leaks, though no pattern or entropy heuristic catches 100% of custom secret formats — always review masked output before sharing or calling AI.
* Phone-number masking, screenshot OCR, working-vs-broken diff mode, user login/accounts, Slack/Discord bots, and live log streaming are out of scope for v1.
* By design in v1, this repository includes no Dockerfiles, automated test framework files, CI/CD workflows, Redux, Prisma, or AWS SDKs. All pure logic lives in `packages/core` so automated tests and containers can be added cleanly post-v1.
