import { ArrowRight, Loader2, ShieldCheck, Terminal } from "lucide-react";
import { Link } from "react-router-dom";
import { SampleIncidentPreview } from "@/components/SampleIncidentPreview";
import { Button } from "@/components/ui/button";
import { ALL_SAMPLES } from "@/lib/samples";

export function HomePage({ isBusy, onOpenSample }) {
  const defaultSample = ALL_SAMPLES[0];

  function handleSeeSample() {
    if (!defaultSample) return;
    onOpenSample(defaultSample.content);
  }

  return (
    <section className="space-y-8 py-2">
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1 text-xs font-medium text-[var(--muted-foreground)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
            Secrets masked in your browser before analysis
          </div>

          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Find what broke first, without leaking secrets.
          </h1>

          <p className="text-base leading-relaxed text-[var(--muted-foreground)]">
            When production breaks, CrashCard shows what broke first, what changed just before, and
            how your team fixed it last time.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              type="button"
              disabled={isBusy}
              onClick={handleSeeSample}
              className="bg-[var(--accent)] text-[var(--accent-foreground)] hover:opacity-90"
            >
              {isBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              See a sample incident
            </Button>

            <Link to="/try">
              <Button type="button" variant="outline">
                <Terminal className="h-4 w-4" />
                Paste your own log
              </Button>
            </Link>
          </div>

          <dl className="grid grid-cols-1 gap-3 border-t border-[var(--border)] pt-5 text-sm sm:grid-cols-3">
            <div>
              <dt className="font-medium">1. Local scrubbing</dt>
              <dd className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                API keys, tokens, and DSNs are masked inside a browser worker.
              </dd>
            </div>
            <div>
              <dt className="font-medium">2. Root vs. cascade</dt>
              <dd className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                Separates the initial trigger from noisy downstream symptoms.
              </dd>
            </div>
            <div>
              <dt className="font-medium">3. Offline fallback</dt>
              <dd className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                Rules work even when AI is offline or rate-limited.
              </dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-6">
          <SampleIncidentPreview isBusy={isBusy} onSeeSample={handleSeeSample} />
        </div>
      </div>
    </section>
  );
}
