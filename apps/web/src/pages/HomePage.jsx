import { ArrowRight, Play, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { SampleIncidentPreview } from "@/components/SampleIncidentPreview";
import { Button } from "@/components/ui/button";

export function HomePage() {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-6xl flex-col justify-between px-4 py-10 sm:px-6">
      <section className="grid grid-cols-1 items-center gap-10 py-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1 text-xs font-medium text-[var(--muted-foreground)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
            Local-first scrubbing active before any log leaves your browser
          </div>

          <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl sm:leading-[1.1]">
            Find what broke first, without leaking secrets.
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-[var(--muted-foreground)]">
            Paste crash logs or stream production errors. CrashCard strips API keys and DSNs in your browser, separates the initial trigger from noisy cascades, and recalls how you fixed it last time.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link to="/triage">
              <Button
                type="button"
                className="bg-[var(--accent)] text-[var(--accent-foreground)] hover:opacity-90"
              >
                Open Workbench
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>

            <Link to="/triage?sample=postgres">
              <Button type="button" variant="outline">
                <Play className="h-3.5 w-3.5" />
                Try Sample Incident
              </Button>
            </Link>
          </div>

          <dl className="grid grid-cols-1 gap-4 border-t border-[var(--border)] pt-6 text-sm sm:grid-cols-3">
            <div>
              <dt className="font-medium">In-browser privacy</dt>
              <dd className="mt-1 text-xs text-[var(--muted-foreground)]">
                3-layer scrubbing inside a Web Worker before AI or upload.
              </dd>
            </div>
            <div>
              <dt className="font-medium">Root vs. cascade</dt>
              <dd className="mt-1 text-xs text-[var(--muted-foreground)]">
                Pinpoints the earliest root trigger and collapses symptoms.
              </dd>
            </div>
            <div>
              <dt className="font-medium">Offline + team inbox</dt>
              <dd className="mt-1 text-xs text-[var(--muted-foreground)]">
                Deterministic rules work with AI off, plus live project queues.
              </dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-6">
          <SampleIncidentPreview />
        </div>
      </section>

      <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border)] pt-6 text-xs text-[var(--muted-foreground)]">
        <span>CrashCard — Privacy-first crash triage &amp; incident inbox</span>
        <div className="flex items-center gap-5">
          <Link to="/about" className="hover:text-[var(--foreground)]">
            About &amp; Privacy
          </Link>
          <Link to="/benchmarks" className="hover:text-[var(--foreground)]">
            Benchmarks
          </Link>
        </div>
      </footer>
    </div>
  );
}
