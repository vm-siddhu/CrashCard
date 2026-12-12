import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { createProject, listProjects } from "@/lib/api";
import { useAuthSession } from "@/lib/useAuthSession";

const WorkspaceContext = createContext(null);

export function WorkspaceProvider({ children }) {
  const [projects, setProjects] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectError, setProjectError] = useState(null);

  const resetProjectState = useCallback(() => {
    setProjects([]);
    setSelectedId(null);
    setProjectsLoading(false);
    setProjectError(null);
  }, []);

  const auth = useAuthSession(resetProjectState);
  const { handleSignOut } = auth;
  const token = auth.session?.accessToken || null;

  useEffect(() => {
    if (!token) {
      setProjects([]);
      setSelectedId(null);
      setProjectsLoading(false);
      return;
    }

    let cancelled = false;
    setProjectsLoading(true);
    setProjectError(null);

    listProjects(token)
      .then((loaded) => {
        if (cancelled) return;
        setProjects(loaded);
        setSelectedId((prev) =>
          prev && loaded.some((p) => p.id === prev) ? prev : loaded[0]?.id || null
        );
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 401) {
          handleSignOut();
          return;
        }
        setProjectError(err?.message || "Could not load projects.");
      })
      .finally(() => {
        if (!cancelled) setProjectsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, handleSignOut]);

  const handleCreateProject = useCallback(
    async (name) => {
      if (!token) return null;
      setProjectError(null);
      try {
        const created = await createProject(token, name);
        setProjects((prev) => [created, ...prev]);
        setSelectedId(created.id);
        return created;
      } catch (err) {
        if (err?.status === 401) {
          handleSignOut();
          return null;
        }
        setProjectError(err?.message || "Could not create project.");
        return null;
      }
    },
    [token, handleSignOut]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        ...auth,
        token,
        projects,
        selectedId,
        setSelectedId,
        projectsLoading,
        projectError,
        handleCreateProject
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}
