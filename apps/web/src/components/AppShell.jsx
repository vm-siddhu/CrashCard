import {
  Activity,
  Bell,
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  HelpCircle,
  History,
  LayoutDashboard,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Terminal,
  X
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { PrivacyShieldPopover } from "@/components/PrivacyShieldPopover";
import { useToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/lib/workspaceContext";

const NAV_ITEMS = [
  { to: "/overview", label: "Overview", icon: LayoutDashboard },
  { to: "/triage", label: "Log Analyzer", icon: Terminal },
  { to: "/incidents", label: "Error Inbox", icon: Activity },
  { to: "/memory", label: "Fix Playbook", icon: History },
  { to: "/alerts", label: "Alerts", icon: Bell },
  { to: "/settings", label: "Settings", icon: Settings }
];

export function formatProjectLabel(project, allProjects) {
  const dupCount = allProjects.filter(
    (p) => p.name.trim().toLowerCase() === project.name.trim().toLowerCase()
  ).length;
  return dupCount > 1 ? `${project.name} (${project.id.slice(0, 6)})` : project.name;
}

export function AppShell({ theme, onToggleTheme, privacyShield, children }) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { token, projects, selectedId, setSelectedId, handleCreateProject, projectError } = useWorkspace();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [creatingProject, setCreatingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [createBusy, setCreateBusy] = useState(false);

  const projectOptions = useMemo(
    () => projects.map((p) => ({ ...p, displayLabel: formatProjectLabel(p, projects) })),
    [projects]
  );

  async function onCreateSubmit(event) {
    event.preventDefault();
    const clean = newProjectName.trim();
    if (!clean) return;
    setCreateBusy(true);
    const created = await handleCreateProject(clean);
    setCreateBusy(false);
    if (created) {
      setNewProjectName("");
      setCreatingProject(false);
      showToast(`Project "${created.name}" created`);
    }
  }

  function handleSelectProject(event) {
    const val = event.target.value;
    if (val === "__create__") {
      if (!token) {
        navigate("/settings");
        return;
      }
      setCreatingProject(true);
      return;
    }
    setSelectedId(val || null);
  }

  return (
    <div className="flex min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[var(--border)] bg-[var(--sidebar)] transition-all duration-150 lg:static ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        } ${collapsed ? "w-16" : "w-56"}`}
      >
        <div className="flex h-14 items-center justify-between border-b border-[var(--border)] px-3.5">
          <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <ShieldCheck className="h-5 w-5 shrink-0 text-[var(--accent)]" />
            {!collapsed && <span>CrashCard</span>}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden rounded p-1 text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)] lg:inline-flex"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
            className="rounded p-1 text-[var(--muted-foreground)] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Primary" className="flex-1 space-y-1 p-2.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                  isActive
                    ? "bg-[var(--accent)]/12 text-[var(--accent)]"
                    : "text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span>{label}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="relative border-t border-[var(--border)] p-2.5">
          <button
            type="button"
            onClick={() => setHelpOpen((o) => !o)}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
          >
            <HelpCircle className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Docs &amp; Privacy</span>}
          </button>
          {helpOpen && (
            <div className="absolute bottom-14 left-2.5 z-50 w-48 rounded-lg border border-[var(--border)] bg-[var(--card)] p-1.5 text-xs shadow-lg">
              <Link
                to="/about"
                onClick={() => { setHelpOpen(false); setMobileOpen(false); }}
                className="block rounded px-2.5 py-1.5 hover:bg-[var(--muted)]"
              >
                About &amp; Privacy
              </Link>
              <Link
                to="/benchmarks"
                onClick={() => { setHelpOpen(false); setMobileOpen(false); }}
                className="block rounded px-2.5 py-1.5 text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
              >
                Benchmarks (Dev)
              </Link>
            </div>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--card)] px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="rounded-md border border-[var(--border)] p-1.5 text-[var(--muted-foreground)] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <select
              aria-label="Active project"
              value={selectedId || ""}
              onChange={handleSelectProject}
              className="h-8 max-w-[180px] rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 text-xs font-medium sm:max-w-[240px]"
            >
              {!token && <option value="">Guest Mode (Try Locally)</option>}
              {token && projectOptions.length === 0 && <option value="">No projects yet</option>}
              {projectOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.displayLabel}
                </option>
              ))}
              <option value="__create__">+ Create Project</option>
            </select>
          </div>

          <div className="flex items-center gap-2.5">
            <PrivacyShieldPopover {...privacyShield} />

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] hover:bg-[var(--muted)]"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {creatingProject && (
          <div className="border-b border-[var(--border)] bg-[var(--muted)] px-4 py-2.5 sm:px-6">
            <form onSubmit={onCreateSubmit} className="mx-auto flex max-w-6xl flex-wrap items-center gap-2">
              <FolderPlus className="h-4 w-4 text-[var(--accent)]" />
              <input
                type="text"
                required
                maxLength={80}
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                placeholder="New project name (e.g. Payments API)"
                className="h-8 min-w-[200px] flex-1 rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 text-xs focus:border-[var(--accent)] focus:outline-none"
              />
              <Button type="submit" size="sm" disabled={createBusy} className="bg-[var(--accent)] text-[var(--accent-foreground)]">
                {createBusy ? "Creating..." : "Create"}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setCreatingProject(false)}>
                Cancel
              </Button>
              {projectError && <span className="text-xs text-red-500">{projectError}</span>}
            </form>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
