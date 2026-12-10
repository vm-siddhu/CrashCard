import { Cpu, Database, Lock, Server, ShieldAlert, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export function AboutPage() {
  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          <h1 className="text-xl font-semibold">About CrashCard — Privacy &amp; Architecture</h1>
        </div>
        <p className="mt-2 text-sm text-[var(--muted-foreground)]">
          CrashCard helps students, hackathon teams, and indie developers pinpoint the root cause
          inside messy crash logs while masking secrets locally before any network call.
        </p>
        <div className="mt-4">
          <Link to="/">
            <Button type="button" size="sm">
              Analyze a Crash Log
            </Button>
          </Link>
        </div>
      </div>

      {/* Local vs Network Boundary */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-base font-semibold">What Runs Locally vs. What Hits the Network</h2>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
              100% In-Browser (Web Worker)
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              <li>• Raw pasted or dropped logs live only in browser memory.</li>
              <li>• Input normalization, 2 MB / 20,000-line checks, and one-click trim.</li>
              <li>• 3-layer secret &amp; PII scrubber + interactive Review unmask/mask overrides.</li>
              <li>• Multi-line stack grouping, signature clustering, Domino trigger scoring, and timeline bucketing.</li>
              <li>• Web Crypto SHA-256 fingerprinting for Fix Memory matching.</li>
            </ul>
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-300">
              Backend API Endpoints (Scrubbed Data Only)
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              <li>
                • <code>POST /api/analyze</code> receives <strong>only</strong> the scrubbed
                shortlist (top 1–3 candidates with ±10 context lines, top pattern summaries, tool
                hint, and rule confidence) — never the full raw or scrubbed log.
              </li>
              <li>
                • <code>POST /api/cards</code> saves only the scrubbed Debug Card payload (re-scrubbed
                on the server) with 1, 7, or 30-day expiry.
              </li>
              <li>
                • <code>POST /api/memory</code> stores only a scrubbed 1-line fix note (max 200
                chars) and trigger hash keyed by an anonymous <code>X-Device-Id</code>.
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Scrubbing, Expiry & Device Memory */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Lock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            3-Layer Scrubbing
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--muted-foreground)]">
            Layer A catches known keys, JWTs, PEM blocks, DB URLs, emails, IPs, and OS user paths.
            Layer B catches key-value secrets. Layer C flags high-entropy strings as{" "}
            <em>possible</em> secrets while allow-listing git SHAs, UUIDs, and integrity hashes.
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Server className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Card Expiry &amp; Deletion
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--muted-foreground)]">
            Shared cards use 128-bit random IDs, send <code>noindex</code>,{" "}
            <code>no-referrer</code>, and <code>no-store</code> headers, and expire after 1, 7, or
            30 days. Creators get a delete token (stored on the server only as a SHA-256 hash) to
            remove a card early.
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Database className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            Anonymous Fix Memory
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--muted-foreground)]">
            Fix Memory is scoped to an anonymous UUID in <code>localStorage</code> (sent via{" "}
            <code>X-Device-Id</code>). Clearing browser storage resets access to your saved fixes,
            so use <strong>Export my fixes (JSON)</strong> on the Fix Memory page for backups.
          </p>
        </div>
      </div>

      {/* Honest Limits & v1 Scope */}
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-6 shadow-sm dark:border-amber-800 dark:bg-amber-950/30">
        <div className="flex items-center gap-2 text-sm font-semibold text-amber-950 dark:text-amber-200">
          <ShieldAlert className="h-4 w-4" />
          Honest Limitations &amp; v1 Scope
        </div>
        <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-amber-950 dark:text-amber-100">
          <li>
            • <strong>Not a 100% guarantee:</strong> Automated pattern and entropy checks cannot
            catch every proprietary token format or custom secret. Always inspect the Review screen
            before analyzing with AI or sharing a Debug Card.
          </li>
          <li>
            • <strong>AI prompt-injection defense &amp; command safety:</strong> Log excerpts sent
            to Gemini are marked as untrusted data, validated strictly against Zod schemas and sent
            line numbers, and stripped of destructive commands (like <code>rm -rf</code> or{" "}
            <code>DROP</code>). Always review suggested commands before running them.
          </li>
          <li>
            • <strong>Intentionally excluded in v1:</strong> User accounts/login, team workspaces,
            Slack/Discord bots, live log streaming, phone-number masking, Dockerfiles, automated
            test suites, CI/CD pipelines, Redux, Prisma, and AWS SDKs.
          </li>
          <li>
            • <strong>Planned next steps:</strong> Working-vs-Broken log diff mode, automated unit
            and end-to-end test suites over <code>@crashcard/core</code>, and container deployment.
          </li>
        </ul>
      </div>
    </section>
  );
}
