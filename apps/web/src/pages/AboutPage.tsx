import { Cpu, Database, Lock, Server, ShieldAlert, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export function AboutPage() {
  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[var(--accent)]" />
          <h1 className="text-xl font-semibold">About CrashCard — Privacy &amp; How It Works</h1>
        </div>
        <p className="mt-2 text-sm text-[var(--muted-foreground)]">
          CrashCard hides secrets directly inside your browser before crash logs ever leave your machine, pinpoints the root cause inside noisy stack traces, and links recurring incidents to deploys and past fixes.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/triage"><Button type="button" size="sm">Open Log Analyzer</Button></Link>
          <Link to="/incidents"><Button type="button" size="sm" variant="outline">Open Error Inbox</Button></Link>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-base font-semibold">What Stays Local vs. What Hits the Server</h2>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
              In Your Browser
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-[var(--muted-foreground)]">
              <li>• Pasted or dropped logs up to 2 MB stay strictly in browser memory.</li>
              <li>• Automatic secret redaction catches API keys, passwords, emails, and IPs.</li>
              <li>• Multi-line stack grouping, root-cause scoring, and timeline charts run offline.</li>
              <li>• Large log files (&gt; 2 MB) stream part by part, keeping private key blocks whole and scrubbing secrets before compressed upload.</li>
            </ul>
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
              Protected Server &amp; Background Processing
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-[var(--muted-foreground)]">
              <li>• Optional AI summaries receive only the top 1–3 redacted trigger excerpts, never full raw logs.</li>
              <li>• Live error intake deduplicates repeated events, enforces per-project quotas, and queues bursts safely.</li>
              <li>• Large file uploads are processed one compressed part at a time, re-scrubbed, and deleted immediately after analysis.</li>
              <li>• Scheduled cleanup removes old events (&gt; 30 days) and stale unfinished uploads (&gt; 1 day).</li>
            </ul>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Lock className="h-4 w-4 text-[var(--accent)]" />
            Privacy Shield
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--muted-foreground)]">
            Detects provider API keys, JWTs, private key blocks, database URLs, emails, IP addresses, usernames, and high-entropy tokens—plus custom sensitive words you define.
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Server className="h-4 w-4 text-[var(--accent)]" />
            Evidence &amp; Command Safety
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--muted-foreground)]">
            Separates proven deploy/request links from timing coincidences, isolates untrusted log blocks from AI instructions, and warns against destructive shell commands.
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Database className="h-4 w-4 text-[var(--accent)]" />
            Project Isolation &amp; Playbook
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--muted-foreground)]">
            Every project verifies strict account membership before reading or updating incidents. Browser Fix Playbook notes can be exported to JSON anytime.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <ShieldAlert className="h-4 w-4 text-[var(--accent)]" />
          Good to Know
        </div>
        <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-[var(--muted-foreground)]">
          <li>• No pattern or entropy detector can guarantee 100% coverage of proprietary internal formats—use <strong>Review Redactions</strong> before sharing reports externally.</li>
          <li>• When AI is turned off or unavailable, the offline rule engine continues providing deterministic explanations and fix checklists.</li>
        </ul>
      </div>
    </section>
  );
}
