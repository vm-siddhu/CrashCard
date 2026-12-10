import { getCoreReadyMessage, MAX_INPUT_BYTES, MAX_INPUT_LINES } from "@crashcard/core";
import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Button } from "@/components/ui/button";

function FoundationPlaceholder() {
  const [clicks, setClicks] = useState(0);
  const coreMessage = getCoreReadyMessage("apps/web");

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 py-12">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <div className="flex items-center gap-2 text-slate-900">
          <ShieldCheck className="h-5 w-5 text-emerald-600" />
          <h1 className="text-xl font-semibold">CrashCard</h1>
        </div>

        <p className="mt-2 text-sm text-[var(--muted-foreground)]">
          Paste a crash log. Get the root cause, with your secrets already hidden.
        </p>

        <div className="mt-5 rounded-lg bg-[var(--muted)] p-4 font-mono text-xs text-slate-800">
          <div>{coreMessage}</div>
          <div className="mt-1 text-slate-600">
            Limits: {MAX_INPUT_BYTES.toLocaleString()} bytes / {MAX_INPUT_LINES.toLocaleString()}{" "}
            lines
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <Button type="button" onClick={() => setClicks((prev) => prev + 1)}>
            Verify UI Button ({clicks})
          </Button>
          <span className="text-xs text-[var(--muted-foreground)]">
            Phase 0 foundation active
          </span>
        </div>
      </div>
    </main>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="*" element={<FoundationPlaceholder />} />
      </Routes>
    </BrowserRouter>
  );
}
