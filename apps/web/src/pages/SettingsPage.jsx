import { LogOut } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { AuditLogPanel } from "@/components/AuditLogPanel";
import { AuthFormCard } from "@/components/AuthFormCard";
import { FailedJobsPanel } from "@/components/FailedJobsPanel";
import { ProjectKeysPanel } from "@/components/ProjectKeysPanel";
import { ProjectsListPanel } from "@/components/ProjectsListPanel";
import { Button } from "@/components/ui/button";
import { useProjectJobs } from "@/lib/useProjectJobs";
import { useProjectSettings } from "@/lib/useProjectSettings";

const SETTINGS_TABS = [
  { id: "keys", label: "Projects & API Keys" },
  { id: "quickstart", label: "Quick-Start & Jobs" },
  { id: "audit", label: "Audit Log" }
];

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = SETTINGS_TABS.some((t) => t.id === searchParams.get("tab"))
    ? searchParams.get("tab")
    : "keys";

  const {
    session, authBusy, authError, authInfo,
    projects, selectedId, setSelectedId, projectsLoading, projectError,
    keys, keysLoading, keysMutating, createdRawKey, setCreatedRawKey, keysError,
    handleSignOut, handleAuthSubmit, handleCreateProject, handleCreateKey, handleRevokeKey
  } = useProjectSettings();

  const activeProject = projects.find((project) => project.id === selectedId) || null;
  const jobs = useProjectJobs(session?.accessToken || null, activeProject, handleSignOut);

  if (!session?.accessToken) {
    return (
      <AuthFormCard
        isSubmitting={authBusy}
        errorMessage={authError}
        infoMessage={authInfo}
        onSubmit={handleAuthSubmit}
      />
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
        <div>
          <h1 className="text-lg font-semibold">Settings</h1>
          <p className="text-xs text-[var(--muted-foreground)]">Signed in as {session.user.email}</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={handleSignOut}>
          <LogOut className="h-4 w-4" />
          Sign out
        </Button>
      </div>

      <div role="tablist" className="flex flex-wrap gap-1 rounded-xl border border-[var(--border)] bg-[var(--card)] p-1.5">
        {SETTINGS_TABS.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={activeTab === tab.id}
            onClick={() => setSearchParams({ tab: tab.id })}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === tab.id
                ? "bg-[var(--muted)] text-[var(--foreground)] shadow-sm"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "keys" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <ProjectsListPanel
              projects={projects}
              selectedId={selectedId}
              isLoading={projectsLoading}
              errorMessage={projectError}
              onSelectProject={setSelectedId}
              onCreateProject={handleCreateProject}
            />
          </div>
          <div className="lg:col-span-7">
            {activeProject ? (
              <ProjectKeysPanel
                project={activeProject}
                projects={projects}
                keys={keys}
                isLoading={keysLoading}
                isMutating={keysMutating}
                createdRawKey={createdRawKey}
                errorMessage={keysError}
                onCreateKey={handleCreateKey}
                onRevokeKey={handleRevokeKey}
                onDismissRawKey={() => setCreatedRawKey(null)}
              />
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-sm text-[var(--muted-foreground)]">
                Select or create a project to manage API keys.
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "quickstart" && (
        activeProject ? (
          <FailedJobsPanel
            project={activeProject}
            createdRawKey={createdRawKey}
            failedJobs={jobs.failedJobs}
            isLoadingJobs={jobs.isLoadingJobs}
            isRetryingId={jobs.isRetryingId}
            onRetryJob={jobs.handleRetryJob}
            onSendTestError={jobs.handleSendTestError}
          />
        ) : (
          <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-sm text-[var(--muted-foreground)]">
            Create a project in Projects &amp; API Keys first to get SDK setup snippets.
          </div>
        )
      )}

      {activeTab === "audit" && <AuditLogPanel />}
    </section>
  );
}
