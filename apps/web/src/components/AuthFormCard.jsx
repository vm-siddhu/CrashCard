import { Loader2, Lock } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function AuthFormCard({ isSubmitting, errorMessage, infoMessage, onSubmit }) {
  const [mode, setMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  function handleSubmit(event) {
    event.preventDefault();
    onSubmit(mode, email.trim(), password);
  }

  return (
    <div className="mx-auto max-w-md rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Lock className="h-4 w-4 text-[var(--accent)]" />
        <h1>{mode === "signin" ? "Sign in to CrashCard" : "Create a CrashCard account"}</h1>
      </div>
      <p className="mt-1 text-xs text-[var(--muted-foreground)]">
        Manage isolated projects and ingest keys. Each account sees only its own projects.
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg bg-[var(--muted)] p-1 text-xs font-medium">
        {[
          ["signin", "Sign in"],
          ["signup", "Create account"]
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setMode(value)}
            className={`rounded-md py-1.5 ${
              mode === value
                ? "bg-[var(--card)] text-[var(--foreground)] shadow-sm"
                : "text-[var(--muted-foreground)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <div>
          <label htmlFor="auth-email" className="block text-xs font-medium">
            Email
          </label>
          <input
            id="auth-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="auth-password" className="block text-xs font-medium">
            Password (8+ characters)
          </label>
          <input
            id="auth-password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        {errorMessage && (
          <p className="rounded-md border border-[var(--border)] bg-[var(--muted)] p-2.5 text-xs">
            {errorMessage}
          </p>
        )}
        {infoMessage && (
          <p className="rounded-md border border-[var(--accent)]/40 bg-[var(--muted)] p-2.5 text-xs">
            {infoMessage}
          </p>
        )}

        <Button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-[var(--accent)] text-[var(--accent-foreground)] hover:opacity-90"
        >
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {mode === "signin" ? "Sign in" : "Create account"}
        </Button>
      </form>
    </div>
  );
}
