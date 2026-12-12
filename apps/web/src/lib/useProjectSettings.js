import { useCallback, useEffect, useState } from "react";
import {
  createIngestKey,
  createProject,
  listIngestKeys,
  listProjects,
  revokeIngestKey
} from "@/lib/api";
import { useAuthSession } from "@/lib/useAuthSession";

export function useProjectSettings() {
  const [projects, setProjects] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectError, setProjectError] = useState(null);
  const [keys, setKeys] = useState([]);
  const [keysLoading, setKeysLoading] = useState(false);
  const [keysMutating, setKeysMutating] = useState(false);
  const [createdRawKey, setCreatedRawKey] = useState(null);
  const [keysError, setKeysError] = useState(null);

  const resetProjectState = useCallback(() => {
    setProjects([]);
    setSelectedId(null);
    setKeys([]);
    setCreatedRawKey(null);
  }, []);

  const auth = useAuthSession(resetProjectState);
  const { handleSignOut } = auth;
  const token = auth.session?.accessToken || null;

  const handleRequestError = useCallback(
    (err, setError, fallbackMessage) => {
      if (err?.status === 401) {
        handleSignOut();
        return;
      }
      setError(err?.message || fallbackMessage);
    },
    [handleSignOut]
  );

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setProjectsLoading(true);
    setProjectError(null);

    listProjects(token)
      .then((loaded) => {
        if (cancelled) return;
        setProjects(loaded);
        setSelectedId((prev) => (prev && loaded.some((p) => p.id === prev) ? prev : loaded[0]?.id || null));
      })
      .catch((err) => {
        if (!cancelled) handleRequestError(err, setProjectError, "Could not load projects.");
      })
      .finally(() => {
        if (!cancelled) setProjectsLoading(false);
      });

    return () => { cancelled = true; };
  }, [token, handleRequestError]);

  useEffect(() => {
    if (!token || !selectedId) {
      setKeys([]);
      return;
    }
    let cancelled = false;
    setKeysLoading(true);
    setKeysError(null);
    setCreatedRawKey(null);

    listIngestKeys(token, selectedId)
      .then((loaded) => { if (!cancelled) setKeys(loaded); })
      .catch((err) => {
        if (!cancelled) handleRequestError(err, setKeysError, "Could not load keys.");
      })
      .finally(() => { if (!cancelled) setKeysLoading(false); });

    return () => { cancelled = true; };
  }, [token, selectedId, handleRequestError]);

  async function handleCreateProject(name) {
    if (!token) return false;
    setProjectError(null);
    try {
      const created = await createProject(token, name);
      setProjects((prev) => [created, ...prev]);
      setSelectedId(created.id);
      return true;
    } catch (err) {
      handleRequestError(err, setProjectError, "Could not create project.");
      return false;
    }
  }

  async function handleCreateKey(label) {
    if (!token || !selectedId) return;
    setKeysMutating(true);
    setKeysError(null);
    try {
      const result = await createIngestKey(token, selectedId, label);
      setCreatedRawKey(result.rawKey);
      setKeys((prev) => [result.key, ...prev]);
    } catch (err) {
      handleRequestError(err, setKeysError, "Could not create ingest key.");
    } finally {
      setKeysMutating(false);
    }
  }

  async function handleRevokeKey(keyId) {
    if (!token || !selectedId) return;
    setKeysMutating(true);
    setKeysError(null);
    try {
      const revoked = await revokeIngestKey(token, selectedId, keyId);
      setKeys((prev) => prev.map((k) => (k.id === keyId ? { ...k, revokedAt: revoked.revokedAt } : k)));
    } catch (err) {
      handleRequestError(err, setKeysError, "Could not revoke key.");
    } finally {
      setKeysMutating(false);
    }
  }

  return {
    ...auth,
    projects, selectedId, setSelectedId, projectsLoading, projectError,
    keys, keysLoading, keysMutating, createdRawKey, setCreatedRawKey, keysError,
    handleCreateProject, handleCreateKey, handleRevokeKey
  };
}
