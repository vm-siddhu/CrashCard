# CrashCard

**Paste a crash log or stream errors live. Find what broke, protect secrets, and link failures to deploys.**

CrashCard masks secrets locally before data leaves the browser or client app, separates root-cause triggers from downstream cascades, queues incoming app errors via `pg-boss`, links incidents to deploy releases using explicit evidence rules, and handles multi-megabyte crash files via browser-side chunked streaming uploads.

---

## Architecture

```mermaid
flowchart LR
  AppSDK["Host App / packages/sender"] -->|scrubbed batch + eventId| API["Express API (apps/api)"]
  Browser["Browser (apps/web + Web Workers)"] -->|"/try: shortlist only (POST /api/analyze)"| API
  Browser -->|"/upload: gzipped scrubbed chunks -> Signed PUT"| Storage["Supabase Storage (crash-uploads)"]
  API -->|auth, incidents, releases, uploads| PG["Supabase Postgres + Auth + RLS"]
  API -->|enqueue ingest-events & process-upload| Boss["pg-boss Queue (Postgres)"]
  Boss --> Worker["Background Worker (apps/api/src/worker.js)"]
  Worker -->|dedup, group, extract upload errors, cleanup| PG
  Worker -->|download part -> gunzip -> re-scrub -> remove| Storage
  API -->|shortlist only, prompt-injection guard| Gemini["Google Gemini (@google/genai) + offline fallback"]
  Worker -->|new incident cause / fallback| Gemini
```

### Core Capabilities
1. **3-Layer Secret Scrubber (`packages/core`):** Redacts provider API keys, JWTs, PEM private key blocks, database/HTTP URLs with credentials, emails, private IPs, user paths, key-value secrets, and high-entropy strings in a single idempotent pass. Runs in browser Web Workers and re-runs on the API/worker before storage or LLM calls.
2. **Try Without Sign-In (`/try`) & Debug Cards (`/c/:id`):** Scrubs locally, clusters stack traces, scores triggers, renders a Recharts error-spike timeline, fetches shortlist-only Gemini diagnosis with offline `knownErrors.ts` fallback, and shares expiring (`1`/`7`/`30`-day) cards or local `X-Device-Id` Fix Memory.
3. **Project Error Inbox (`/incidents`, `/settings`):** Supabase Auth accounts, project roles (`owner`/`member`), SHA-256 hashed ingest keys, database-backed per-project rate limits (`429` + `Retry-After`), `packages/sender` Express middleware + bounded retry queue, `pg-boss` retries + DLQ failed-jobs viewer, release tracking (`POST /api/ingest/releases`), and transparent evidence badges (`strong`, `some`, `not enough evidence`).
4. **Chunked Large File Upload (`/upload`):** Reads selected files with `file.stream()` in a Web Worker, splits on newlines keeping PEM private keys whole, scrubs locally, gzips parts, retries failed parts individually to private Supabase Storage signed URLs, processes 1 part at a time in the worker, deletes parts immediately after grouping, and cleans unfinished uploads (>1 day) plus old events (>30 days) on an hourly `pg-boss` schedule.

---

## Tech Stack

* **Monorepo:** npm workspaces (`apps/web`, `apps/api`, `packages/core`, `packages/sender`) with ESM (`"type": "module"`).
* **Web:** React 19, Vite, Tailwind CSS, React Router, Recharts, Web Workers (`analyze.worker.ts`, `uploadWorker.js`).
* **API & Worker:** Node.js 22, Express, Zod, Helmet, `pg-boss` (Postgres queue + cron scheduler), `@google/genai`.
* **Database, Auth & Storage:** Supabase Postgres + Auth + private Storage bucket (`crash-uploads`), accessed via `SUPABASE_SERVICE_ROLE_KEY` on the server only.
* **Containers & CI:** Docker Compose (`api`, `worker`, `web` on `nginxinc/nginx-unprivileged`), GitHub Actions (`.github/workflows/ci.yml`).

---

## Setup & Migrations (Docker Compose — Fresh Clone)

### 1. Apply Supabase SQL Migrations in Order
Before starting the stack against a fresh Supabase project, run all four files in `apps/api/src/db/migrations/` inside **Supabase SQL Editor** in strict numeric order:
1. `001_projects_and_keys.sql` — `projects`, `project_members`, `ingest_keys`, project RLS policies, and `create_project_with_owner` RPC.
2. `002_ingest_incidents_queue.sql` — `incidents`, `events`, `seen_events`, `failed_jobs`, `rate_windows`, `ai_daily_usage`, `ingest_error_event`, and `cleanup_old_events` RPC.
3. `003_releases_and_fixes.sql` — `releases`, `incident_fixes`, `debug_cards`, `fix_memories`, updated `ingest_error_event` with `release_id`, and `record_incident_fix` RPC.
4. `004_uploads.sql` — `uploads` table, `ingest_upload_incident_group` RPC, and `cleanup_old_uploads` RPC.
5. `005_incident_investigating_status.sql` — allows `investigating` status on `incidents`.
6. `006_alerts_and_audit_log.sql` — `alert_rules`, `alert_deliveries`, `audit_logs`, RLS policies, and atomic alert cooldown RPCs.

### 2. Configure Root `.env`
Copy `.env.example` to `.env` at the repository root and fill in your Supabase keys, Postgres `DATABASE_URL`, optional `GEMINI_API_KEY`, and `CLEANUP_SECRET`:

```bash
cp .env.example .env
```

### 3. Start All Services
```bash
docker compose up --build
```
* Web UI: `http://localhost:3000`
* API Health: `http://localhost:4000/api/health`
* API Readiness: `http://localhost:4000/api/ready`

*(Optional for single-service hosting without a separate worker container: set `RUN_WORKER=true` on the API service.)*

---

## Measured Benchmarks & Runtime Checks

> **Root-cause accuracy benchmark (`/benchmarks`, `bench/results.json`):** **not measured yet** (no `bench/results.json` committed; add real labelled logs to `bench/cases/` and run `npm run bench` — see below).

### Measured Local CLI Timings (`npm run play`)
Measured with `performance.now()` on `@crashcard/core`:
* `samples/01-postgres-refused.log` (`1,359` bytes, `14` lines): **13.95 ms** total (`4.01 ms` scrub + `9.95 ms` analyze)
* `samples/06-node-oom-eaddrinuse.log` (`1,165` bytes, `18` lines, multi-run): **18.11 ms** total (`4.33 ms` scrub + `13.77 ms` analyze)
* Synthetic 20,000-line crash log (`~1.49 MB`, `20,000` lines): **486.82 ms** total (`102.25 ms` scrub + `384.56 ms` analyze)

### Running the 80-Case Accuracy Benchmark
1. Place real anonymized/clean failure log files in `bench/cases/`.
2. Add each case entry to `bench/labels.json` (`30` with `"split": "tune"`, `50` with `"split": "eval"`):
   ```json
   {
     "id": "my-real-case-01",
     "split": "tune",
     "file": "my-real-case-01.log",
     "trueTriggerLine": 14,
     "trueCauseKeywords": ["ECONNREFUSED", "5432"],
     "notes": "Optional context"
   }
   ```
3. Run:
   ```bash
   npm run bench -- --split tune
   npm run bench -- --split eval
   ```
   Results are written to `bench/results.json` and displayed on `/benchmarks`.

### Runtime Verification Scripts
* `npm run send:burst`: sends `1,000` unique events + `50` duplicate retries (`1,050` total) through `packages/sender` and verifies `total_incidents=1`, `count=1000`.
* `npm run demo:release`: records a deploy release, sends one matching-file error and one unrelated error, verifying `"strong"` vs `"not enough evidence"`.
* `npm run demo:upload`: streams gzipped scrubbed log parts containing planted fake tokens and PEM key blocks via signed URLs, verifies grouped incidents contain zero raw secrets, and confirms `0` leftover objects remain in Storage.

---

## Production Deployment Guide (API, Worker & Web)

CrashCard ships as three independent services backed by hosted Supabase (`Postgres` + `Auth` + private Storage bucket `crash-uploads`). See [`render.yaml`](render.yaml) for a ready blueprint.

### 1. API Service (`apps/api/Dockerfile`)
* **Command:** `npm --workspace=apps/api run start` (port `4000`, health check `GET /api/health`)
* **Environment Variables:**
  * `NODE_ENV=production`
  * `PORT=4000`
  * `CORS_ORIGIN=https://<your-web-domain>` (comma-separated if multiple origins)
  * `SUPABASE_URL=https://<project>.supabase.co`
  * `SUPABASE_SERVICE_ROLE_KEY=<service-role-secret>`
  * `DATABASE_URL=postgres://<pooler-or-direct-postgres-url>`
  * `RUN_WORKER=false` *(set `true` ONLY if running without the separate worker service)*
  * `INGEST_EVENTS_PER_MINUTE=2000`
  * `MAX_UPLOAD_MB=50`
  * `GEMINI_API_KEY=<optional-gemini-key>` *(if omitted/invalid, deterministic offline rules run automatically)*
  * `GEMINI_MODEL=gemini-3.5-flash-lite`
  * `AI_DAILY_GLOBAL_LIMIT=200`
  * `AI_DAILY_IP_LIMIT=20`
  * `CLEANUP_SECRET=<random-secret-for-manual-cleanup-endpoint>`

### 2. Background Worker Service (`apps/api/Dockerfile`)
* **Command:** `npm --workspace=apps/api run worker`
* **Purpose:** Processes `ingest-events`, `process-upload`, and hourly `retention-cleanup` (`cleanup_old_events()`, `cleanup_old_uploads()`, and stale Storage part deletion).
* **Environment Variables:**
  * `NODE_ENV=production`
  * `SUPABASE_URL=https://<project>.supabase.co`
  * `SUPABASE_SERVICE_ROLE_KEY=<service-role-secret>`
  * `DATABASE_URL=postgres://<pooler-or-direct-postgres-url>`
  * `MAX_UPLOAD_MB=50`
  * `GEMINI_API_KEY=<optional-gemini-key>`
  * `GEMINI_MODEL=gemini-3.5-flash-lite`
  * `AI_DAILY_GLOBAL_LIMIT=200`
  * `AI_DAILY_IP_LIMIT=20`

### 3. Web Frontend (`apps/web/Dockerfile` or Static Site)
* **Build:** `npm ci && npm run build:web` (output `apps/web/dist`; Nginx serves `/index.html` fallback for client-side routes)
* **Environment Variable (build-time arg / static build env):**
  * `VITE_API_BASE_URL=https://<your-api-domain>`
  * *(Never place `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, or `GEMINI_API_KEY` into `apps/web`.)*
