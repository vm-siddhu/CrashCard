# CrashCard v2: Build Spec for the Coding Agent

Put this file in the root of the CrashCard repo. It replaces any earlier upgrade spec. Where it disagrees with `PROJECT_SPEC.md`, **this file wins** (especially on TypeScript, login and Docker).

## 0. Prompts

### First message

```
Read UPGRADE_SPEC.md completely, then read the existing code (PROJECT_SPEC.md
describes version 1). Do not write code yet. Reply with:
1. What the current app does and what you will reuse, in plain words.
2. Anything in the spec that is unclear, risky or clashes with the code.
3. The exact files you will create or change in Phase 1.
Then stop and wait for my approval.
```

### For each phase

```
Start Phase <N> from UPGRADE_SPEC.md. Follow the code style in section 2.
List the files first and wait for my "go". After building, run lint, typecheck
and build and show me the real output. Then explain how the new code works as
if I must explain it in an interview, give me steps to check it by hand, and stop.
```

### Review (new chat, after each phase)

```
Review Phase <N> against UPGRADE_SPEC.md. Look for security holes, one project
seeing another's data, secrets stored or logged, code that is more complex than
needed and features that only look finished. List file and line. Do not fix yet.
```

### When something breaks

```
This failed: <paste error>. Find the cause before changing code, explain it in
plain words, make the smallest fix and tell me how to check it.
```

## 1. Product

**Promise:** When production breaks, CrashCard shows what broke first, what changed just before, and how your team fixed it last time.

For any software team. Three ways in:

1. **Automatic:** an app sends errors with a project key.
2. **Large file:** a signed-in user uploads a big log.
3. **Paste:** the current flow, no account. This is the public demo.

Not building: performance monitoring, session replay, billing, mobile apps, Kafka, Redis, microservices, AWS.

## 2. Code style

The owner knows JavaScript, React, Node and Express well, and only basic TypeScript. Write code he can read and explain.

- **All new code is JavaScript:** `.js` for Node, `.jsx` for React, ES modules.
- **Do not convert or rewrite the existing TypeScript.** It works. JavaScript files import from it. Make only the smallest changes needed there.
- Set `"allowJs": true` and `"checkJs": false` in the web and API `tsconfig.json`. Update the ESLint config so it covers `.jsx`.
- Plain functions and `async`/`await`. No classes, decorators, generics or clever one-liners.
- One job per file. Aim for under 150 lines.
- Clear names. Short comments that say why.
- Backend flow is always `route -> service -> database`. Routes handle the request, services hold the logic.
- Validate all input with Zod.
- React: function components and hooks, `fetch` in one `lib/api.js`, no Redux.
- Few dependencies. Ask before adding one that is not in section 4.

## 3. Architecture

```
 Your app (sender)                 Browser (large file)
 hides secrets, batches            reads in pieces, hides secrets
        |                                   |
        v                                   v
 Intake API (Express)              Supabase Storage (private)
 key, limit, hide again                     |
        |                                   |
        v                                   |
 Queue (pg-boss in Postgres)                |
        |                                   |
        +----------------> Worker (Node) <--+
                           group, count, find cause, ask AI
                                   |
                                   v
                           Postgres (Supabase)
                                   |
                                   v
                     REST API (Express) -> React dashboard
```

The API and worker are two processes built from the same code. You can run more copies of either. If the host allows only one service, `RUN_WORKER=true` starts the worker inside the API.

### Folders

```
apps/web/src/          React (existing + new .jsx pages)
apps/api/src/
  routes/              one file per resource
  services/            logic
  middleware/          sign-in, ingest key, rate limit, errors
  queue/               queue setup and job handlers
  db/                  Supabase client and SQL migrations
  worker.js            worker entry point
packages/core/         existing scrubber and parser (TypeScript)
packages/sender/       small Node package that apps use to send errors
bench/                 benchmark cases and scripts
```

The API already runs with `tsx` and the web app with Vite, so both can import `packages/core`. Run the sender and benchmark scripts with `tsx` too.

## 4. Stack

Existing: React, Vite, Tailwind, shadcn/ui, Recharts, Node, Express, Zod, Supabase Postgres, Gemini.

New: Supabase Auth, Supabase Storage, `pg-boss`, Docker, Docker Compose, GitHub Actions.

## 5. Data

Write the SQL as numbered files in `apps/api/src/db/migrations`.

| Table | Key fields |
| --- | --- |
| `projects` | id, name, created_by |
| `project_members` | project_id, user_id, role (`owner`, `member`) |
| `ingest_keys` | id, project_id, key_hash, revoked_at |
| `incidents` | id, project_id, fingerprint, title, severity, status (`open`, `resolved`, `ignored`), first_seen, last_seen, count, cause (json) |
| `events` | id, project_id, incident_id, message, stack, request_id, release_id, occurred_at |
| `seen_events` | project_id, event_id, seen_at |
| `releases` | id, project_id, version, commit_sha, changed_files, deployed_at |
| `incident_fixes` | id, incident_id, project_id, note, author_id |
| `uploads` | id, project_id, status, total_parts, done_parts, error |
| `rate_windows` | project_id, window_start, count |

- Unique: `incidents (project_id, fingerprint)` and `seen_events (project_id, event_id)`.
- Turn on row level security. The API also checks project membership on every request.
- Store only hashes of ingest keys and show a key once.
- Delete events and seen ids after 30 days.
- Keep the current anonymous Fix Memory and Debug Cards working.

## 6. API

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `POST /api/ingest/events` | ingest key | Up to 100 events; reply `202` |
| `POST /api/ingest/releases` | ingest key | Record a release |
| `GET, POST /api/projects` | user | List and create |
| `POST, DELETE /api/projects/:id/keys` | owner | Create and revoke keys |
| `GET /api/projects/:id/incidents` | member | List, filter, page |
| `GET, PATCH /api/incidents/:id` | member | Detail and status |
| `POST /api/incidents/:id/fixes` | member | Save a fix |
| `POST /api/uploads` | member | Start an upload, get signed URLs |
| `POST /api/uploads/:id/complete` | member | Queue processing |
| `GET /api/uploads/:id` | member | Progress |

## 7. Four behaviours that must work

### 7.1 Repeats are one incident
Use the existing fingerprint code in `packages/core`. Increase `count` and `last_seen`. Keep at most 20 sample events per incident. Do the update in one database function so two workers cannot create two incidents.

### 7.2 Retries never double count
The sender gives every event a random `eventId` and keeps it when retrying. Insert it into `seen_events` first; if it already exists, skip the event. Do this in the same database transaction as the count update.

### 7.3 Queue with retries
The API only checks, hides secrets, queues and replies. Failed jobs retry 3 times with growing delays, then go to a failed-jobs list that the project owner can see and retry. A job must be safe to run twice.

### 7.4 Per-project limits
Store counters in `rate_windows`, not in server memory. Over the limit, reply `429` with `Retry-After`. Also move the current AI daily budget into Postgres.

## 8. Large files

1. A Web Worker reads the file with `file.stream()`, never `file.text()`.
2. It builds parts on line boundaries and keeps a private key block in one part.
3. It hides secrets, compresses each part and uploads it to a signed URL. Retry a failed part alone.
4. The server worker processes one part at a time, hides secrets again, merges counts by fingerprint and keeps only errors and nearby lines.
5. Delete the parts after processing. Delete unfinished uploads after a day.

Make the size limit a setting (`MAX_UPLOAD_MB`) and check it against the Supabase plan.

## 9. Sender

`packages/sender` in plain JavaScript:

```js
const crashcard = createSender({ key: process.env.CRASHCARD_KEY, url });
app.use(crashcard.expressErrorHandler);
crashcard.captureError(err, { requestId });
```

It hides secrets, batches events, retries with a delay, limits how many it holds in memory and never crashes or slows the host app.

## 10. Finding the cause

Rules decide; AI only explains. Evidence:

- which error came first
- a shared request id
- first seen after a release
- a file in the stack trace changed in that release
- a match in `knownErrors.ts`

Show each item with its log lines and label the result **strong**, **some** or **not enough evidence**. Closeness in time is never proof. Call AI once per new incident with the scrubbed shortlist. Everything must work with AI off.

## 11. Website

| Page | Content |
| --- | --- |
| `/` | Promise, "See a sample incident", preview |
| `/try` | Paste box, secrets hidden on the same screen |
| `/incidents` | Severity, count, first and last seen, status |
| `/incidents/:id` | Answer on top, clickable chain of events, release, fixes |
| `/upload` | Large file with progress |
| `/settings` | Project, keys, setup steps, send a test error, failed jobs |
| `/benchmarks` | Real results and method |

One accent colour; red and amber only for severity. Code font only for logs. Plain headings: "What broke", "Why we think so", "What to try". Loading, empty and error states. Works on a phone. Never render log text or AI output as HTML.

## 12. Docker

- `apps/api/Dockerfile` (used by both `api` and `worker`): build from the repo root, non-root user, health check.
- `apps/web/Dockerfile`: Vite build, served by Nginx with all routes going to `index.html`.
- `docker-compose.yml`: `api`, `worker`, `web`, started by `docker compose up --build`.
- Supabase stays hosted. Secrets come from `.env`, never baked into an image. Provide `.env.example`, including the Postgres connection string for the queue. Only public values go to the web build.
- GitHub Actions: lint, typecheck, web build and image builds on each push.

## 13. No automated tests

Do not add test frameworks or test files. Check by hand, plus two scripts:

- `scripts/send-burst.js`: sends one error 1,000 times, including retries. Expect one incident with a count of 1,000.
- `bench/run.js`: collect 80 failure logs (not from `samples/`); the owner marks the true cause first. Tune on 30, report on the other 50. Compare first error line, last error line, AI alone, CrashCard rules and CrashCard with AI. Save correct counts and percentages to `bench/results.json`.

Never invent numbers. The website and README use only results these scripts produced.

## 14. Phases

| Phase | Build | Done when |
| --- | --- | --- |
| 1 | Docker, benchmark script, first cases | Starts with one command; baseline saved |
| 2 | New home page, `/try`, result view | One click shows a full sample |
| 3 | Sign-in, projects, keys | A second account cannot see the first's data |
| 4 | Intake, queue, worker, grouping, limits, sender | Burst script gives one incident, count 1,000 |
| 5 | Releases, evidence, team fixes | An incident shows its release and why |
| 6 | Large file upload | A big file processes without freezing the page |
| 7 | Deploy, `/benchmarks`, README with architecture diagram | All numbers come from scripts |

Commit after each phase. If time is short, stop after Phase 5.

## 15. Finished means

- `docker compose up --build` works on a fresh clone with only `.env` added.
- A test app's crash appears without pasting.
- A planted fake secret is never in the database, storage or server logs.
- Stopping the worker loses no events; they process when it restarts.
- With the AI key removed, incidents still show a rule-based result.
- The owner can explain the path of one error from the app to the screen.
