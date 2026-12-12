import { Cpu, Database, Lock, Server, ShieldAlert, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export function AboutPage() {
  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[var(--accent)]" />
          <h1 className="text-xl font-semibold">About CrashCard — Privacy &amp; Architecture</h1>
        </div>
        <p className="mt-2 text-sm text-[var(--muted-foreground)]">
          CrashCard hides secrets in your browser before logs leave your machine, separates root-cause triggers from cascades, links deploys with real evidence, and clusters live project errors in background queues.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/try"><Button type="button" size="sm">Try Without Sign-In</Button></Link>
          <Link to="/benchmarks"><Button type="button" size="sm" variant="outline">View Benchmarks</Button></Link>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-base font-semibold">What Runs Locally vs. Server Architecture</h2>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
              In-Browser Web Workers
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-[var(--muted-foreground)]">
              <li>• Raw pasted or dropped logs on /try stay strictly in browser memory.</li>
              <li>• 3-layer secret &amp; PII scrubber + interactive unmask/mask overrides.</li>
              <li>• Multi-line stack grouping, Domino trigger scoring, and timeline bucketing.</li>
              <li>• Large files on /upload stream via file.stream(), split on newlines keeping private key blocks together, scrub, gzip, and PUT directly to signed URLs.</li>
            </ul>
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
              API, Background Worker &amp; Supabase
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-[var(--muted-foreground)]">
              <li>• API endpoints re-scrub every shortlist, card, event, release, and upload part with @crashcard/core.</li>
              <li>• Live error ingestion (POST /api/ingest/events) enforces per-project DB rate limits and queues batches in pg-boss.</li>
              <li>• Background worker deduplicates events, tracks release/changed-file evidence, extracts errors from upload parts, and deletes parts immediately after processing.</li>
              <li>• Hourly retention cleanup purges events older than 30 days and unfinished uploads + Storage parts older than 1 day.</li>
            </ul>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Lock className="h-4 w-4 text-[var(--accent)]" />
            3-Layer Scrubbing
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--muted-foreground)]">
            Layer A catches keys, JWTs, PEM private key blocks, DB URLs, emails, IPs, and paths. Layer B catches key-value secrets. Layer C flags high-entropy strings while allow-listing SHAs, UUIDs, and integrity hashes.
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Server className="h-4 w-4 text-[var(--accent)]" />
            Release Evidence &amp; Safety
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--muted-foreground)]">
            Evidence badges distinguish strong links (changed-file match or shared request ID) from weaker timing clues. Untrusted log blocks are delimited before Gemini and dangerous commands are filtered.
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Database className="h-4 w-4 text-[var(--accent)]" />
            Cards, Memory &amp; Isolation
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--muted-foreground)]">
            All project, incident, and upload tables enforce Supabase RLS plus API membership checks. Anonymous Fix Memory stays scoped to your browser UUID (X-Device-Id) with JSON export.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <ShieldAlert className="h-4 w-4 text-[var(--accent)]" />
          Honest Scope &amp; Exclusions
        </div>
        <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-[var(--muted-foreground)]">
          <li>• No regex/entropy scrubber guarantees 100% coverage of proprietary tokens; review masked output before sharing.</li>
          <li>• Intentionally excluded: automated test frameworks, Redux, Prisma, AWS SDKs, Kafka, Redis, phone-number masking, and Stripe billing tiers.</li>
        </ul>
      </div>
    </section>
  );
}
