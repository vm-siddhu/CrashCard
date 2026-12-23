import { FolderPlus } from "lucide-react";
import { useState } from "react";
import { formatProjectLabel } from "@/components/AppShell";
import { Button } from "@/components/ui/button";

export function ProjectsListPanel({
  projects,
  selectedId,
  isLoading,
  errorMessage,
  onSelectProject,
  onCreateProject
}) {
  const [name, setName] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    const ok = await onCreateProject(clean);
    if (ok) setName("");
  }

  return (
    <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
      <h2 className="text-base font-semibold">Your projects</h2>
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New project name"
          className="min-w-0 flex-1 rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-sm focus:border-[var(--accent)] focus:outline-none"
        />
        <Button
          type="submit"
          size="sm"
          className="bg-[var(--accent)] text-[var(--accent-foreground)] hover:opacity-90"
        >
          <FolderPlus className="h-4 w-4" />
          Create
        </Button>
      </form>

      {errorMessage && (
        <p className="text-xs text-[var(--muted-foreground)]">{errorMessage}</p>
      )}

      {isLoading ? (
        <div className="space-y-2 py-1">
          <div className="h-9 animate-pulse rounded-md bg-[var(--muted)]" />
          <div className="h-9 animate-pulse rounded-md bg-[var(--muted)]" />
        </div>
      ) : projects.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--border)] p-4 text-xs text-[var(--muted-foreground)]">
          No projects yet. Create one to generate an ingest key.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {projects.map((project) => (
            <li key={project.id}>
              <button
                type="button"
                onClick={() => onSelectProject(project.id)}
                className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm ${
                  project.id === selectedId
                    ? "border-[var(--accent)] bg-[var(--muted)] font-medium"
                    : "border-[var(--border)] hover:border-[var(--accent)]"
                }`}
              >
                <span>{formatProjectLabel(project, projects)}</span>
                <span className="text-xs text-[var(--muted-foreground)]">{project.role}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
