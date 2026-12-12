import { Plus, ShieldCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export const PRIVACY_RULE_GROUPS = [
  { id: "apiKeys", label: "API Keys & Tokens", categories: ["API_KEY", "TOKEN", "AUTH_TOKEN", "PRIVATE_KEY", "SECRET", "POSSIBLE_SECRET"] },
  { id: "dbUrls", label: "Database URLs", categories: ["DB_URL", "AUTH_URL"] },
  { id: "emails", label: "Email Addresses", categories: ["EMAIL"] },
  { id: "ips", label: "IP Addresses", categories: ["IP"] },
  { id: "users", label: "Usernames", categories: ["USER"] }
];

export function computeDisabledCategories(ruleFlags) {
  const out = [];
  for (const group of PRIVACY_RULE_GROUPS) {
    if (ruleFlags[group.id] === false) {
      out.push(...group.categories);
    }
  }
  return out;
}

export function PrivacyShieldPopover({
  ruleFlags,
  customWords,
  onToggleRule,
  onAddCustomWord,
  onRemoveCustomWord
}) {
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const wrapperRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    function onOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  const allOn = PRIVACY_RULE_GROUPS.every((g) => ruleFlags[g.id] !== false);

  function handleAdd(event) {
    event.preventDefault();
    const clean = word.trim();
    if (!clean) return;
    onAddCustomWord(clean);
    setWord("");
  }

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--muted)] px-2.5 py-1 text-[11px] font-medium text-[var(--foreground)] hover:border-[var(--accent)]"
      >
        <span className={`h-1.5 w-1.5 rounded-full ${allOn ? "bg-emerald-500" : "bg-amber-500"}`} />
        <span>Privacy Shield: {allOn ? "On" : "Custom"}</span>
      </button>

      {open && (
        <div className="absolute right-0 top-10 z-50 w-72 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 text-xs shadow-xl">
          <div className="flex items-center justify-between pb-2">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
              Redaction Rules
            </span>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close Privacy Shield rules">
              <X className="h-3.5 w-3.5 text-[var(--muted-foreground)]" />
            </button>
          </div>

          <div className="space-y-2 border-y border-[var(--border)] py-3">
            {PRIVACY_RULE_GROUPS.map((group) => {
              const checked = ruleFlags[group.id] !== false;
              return (
                <label key={group.id} className="flex cursor-pointer items-center justify-between gap-2">
                  <span>{group.label}</span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleRule(group.id)}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </label>
              );
            })}
          </div>

          <form onSubmit={handleAdd} className="mt-3 space-y-2">
            <label className="block font-medium text-[var(--muted-foreground)]">
              Custom Sensitive Word
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={word}
                maxLength={80}
                onChange={(e) => setWord(e.target.value)}
                placeholder="e.g. acme-internal"
                className="min-w-0 flex-1 rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-xs focus:border-[var(--accent)] focus:outline-none"
              />
              <Button type="submit" size="sm" variant="outline">
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
          </form>

          {customWords.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {customWords.map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => onRemoveCustomWord(w)}
                  className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--muted)] px-2 py-0.5 text-[11px] hover:border-[var(--accent)]"
                >
                  {w} ×
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
