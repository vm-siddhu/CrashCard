# CrashCard

**Paste a crash log. Get the root cause, with your secrets already hidden.**

CrashCard is a privacy-first crash log triage tool for students, hackathon teams, and indie developers. It scrubs secrets locally inside a browser Web Worker, separates the **initial root-cause trigger** from cascading symptom waves, generates an error-spike timeline, explains the failure with AI (with deterministic offline fallback), and lets you share expiring Debug Cards or remember past fixes.

## Live Deployment

* **Web App:** https://crashcard-c3hk.onrender.com
* **API Health:** https://crashcard.onrender.com/api/health
* **API Readiness:** https://crashcard.onrender.com/api/ready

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
   * **Server-enforced re-scrubbing:** Every incoming candidate line, context line, and pattern summary is re-scrubbed via `@crashcard/core` on the server **before** cache lookup, fallback, or calling Gemini. Request bodies are never logged or echoed in error responses.
   * System prompt marks `<UNTRUSTED_LOG_EXCERPT>` strictly as inert data (prompt-injection defense).
   * Validates Gemini JSON output with Zod (`triggerId` and `evidenceLines` verified against sent candidates), filters dangerous commands (`rm -rf`, `git push --force`, `DROP`, `chmod -R 777`, `sudo`, `curl ... | sh`), caches by shortlist hash, enforces per-IP/global daily caps + 20s timeout + 1 retry, and falls back cleanly to `knownErrors.ts`.
3. **Expiring Debug Cards (`POST /api/cards` & `/c/:id`):**
   * Server re-runs `@crashcard/core`'s `scrub()` recursively on every string in the payload before saving to Supabase Postgres (`debug_cards` with RLS enabled and zero public policies).
   * Uses 128-bit random URL-safe IDs, SHA-256 hashed delete tokens, `1` / `7` / `30`-day expiry, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, and generic Open Graph tags.
4. **Device-Scoped Fix Memory (`POST /api/memory` & `/memory`):**
   * Web Crypto (`globalThis.crypto.subtle`) computes SHA-256 `exactKey` (keeping quoted module/identifier names) plus `classKey` while skipping low-specificity errors (`Error: undefined`, plain HTTP `500`).
   * Scoped strictly by validated `X-Device-Id` UUID in `localStorage`, protected by rate limiting + `Cache-Control: no-store`, guarded against rapid duplicate inserts, and re-scrubbed on 1-line notes (`<= 200` chars) before saving to Supabase `fix_memories` (with JSON export).

---

## Tech Stack

* **Monorepo:** npm workspaces (`apps/web`, `apps/api`, `packages/core`) with `"type": "module"` and strict TypeScript (`"strict": true`, zero `any`).
* **Frontend:** React 19, Vite, Tailwind CSS v4, shadcn/ui primitives, React Router, Recharts.
* **Backend:** Node.js, Express, `tsx`, Zod, `helmet`, `cors`, `express-rate-limit`.
* **Database & AI:** Supabase Postgres (`@supabase/supabase-js` in `apps/api` only), Google Gemini (`@google/genai`, default `gemini-3.5-flash-lite`).
* **Checks & CI:** ESLint + TypeScript checks, web production build, Docker builds, and GitHub Actions (`.github/workflows/ci.yml`).

---

## Local Development Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` into a root `.env` file (and optionally `apps/api/.env` for local non-Docker scripts):
* Root `.env`: `PORT`, `CORS_ORIGIN`, `VITE_API_BASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_DAILY_GLOBAL_LIMIT`, `AI_DAILY_IP_LIMIT`, `CLEANUP_SECRET`, `RUN_WORKER`, `MAX_UPLOAD_MB`

Apply the SQL migrations in `apps/api/src/db/migrations/` in numeric order (`001_projects_and_keys.sql`, `002_events_and_incidents.sql`, `003_pgboss_and_releases.sql`) in your Supabase SQL Editor before starting the API and worker.

### 3. Run Locally
```bash
# Terminal 1 — API server (http://localhost:4000)
npm run dev:api

# Terminal 2 — Web app (http://localhost:5173)
npm run dev:web
```

### 4. Verification & CLI Benchmark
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
| `GET /api/health` | Liveness probe | Public (`200 { ok: true, timestamp }`) |
| `GET /api/ready` | Database readiness probe | Lightweight Supabase check (`200` or `503`) |
| `POST /api/analyze` | Shortlist AI diagnosis + fallback | `20` req/min per IP, daily global/IP caps, server re-scrub, Zod + cache |
| `POST /api/cards` | Create expiring Debug Card | `10` req/hr per IP, `100 KB` cap, server re-scrub |
| `GET /api/cards/:id` | Fetch active card | `noindex`, `no-referrer`, `no-store`; unified `404` |
| `DELETE /api/cards/:id` | Delete card early | Requires `X-Delete-Token` (SHA-256 verified) |
| `POST /api/internal/cleanup` | Purge expired cards | Requires `X-Cleanup-Secret` |
| `POST /api/memory` | Save scrubbed 1-line fix note | `60` req/min per IP, `no-store`, `X-Device-Id`, server re-scrub, duplicate guard |
| `GET /api/memory/match` | Match `exact` then `class` | `60` req/min per IP, `no-store`, scoped by `X-Device-Id` |
| `GET /api/memory` | List device memories | `60` req/min per IP, `no-store`, scoped by `X-Device-Id` |
| `PATCH /api/memory/:id/feedback` | Increment `worked` / `failed` | `60` req/min per IP, `no-store`, scoped by `X-Device-Id` |
| `DELETE /api/memory/:id` | Delete memory | `60` req/min per IP, `no-store`, scoped by `X-Device-Id` |

---

## Real Measured Timings (`npm run play`)

Measured locally with `performance.now()` on Node.js (`@crashcard/core`):
* `samples/01-postgres-refused.log` (`1,359` bytes, `14` lines): **13.95 ms** total (`4.01 ms` scrub + `9.95 ms` analyze)
* `samples/06-node-oom-eaddrinuse.log` (`1,165` bytes, `18` lines, multi-run): **18.11 ms** total (`4.33 ms` scrub + `13.77 ms` analyze)
* Synthetic 20,000-line crash benchmark (`~1.49 MB`, `20,000` lines): **486.82 ms** total (`102.25 ms` scrub + `384.56 ms` analyze)

---

## Honest Limits & Out-of-Scope Items

* Automated secret scrubbing reduces leaks, though no pattern or entropy heuristic catches 100% of custom secret formats — always review masked output before sharing or calling AI.
* Phone-number masking, screenshot OCR, working-vs-broken diff mode, user login/accounts, Slack/Discord bots, and live log streaming are not part of the current release.
