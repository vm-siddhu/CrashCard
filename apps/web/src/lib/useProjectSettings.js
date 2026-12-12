import { useCallback, useEffect, useState } from "react";
import { createIngestKey, listIngestKeys, revokeIngestKey } from "@/lib/api";
import { useWorkspace } from "@/lib/workspaceContext";

export function useProjectSettings() {
  const workspace = useWorkspace();
  const { token, selectedId, handleSignOut, handleCreateProject } = workspace;
  const [keys, setKeys] = useState([]);
  const [keysLoading, setKeysLoading] = useState(false);
  const [keysMutating, setKeysMutating] = useState(false);
  const [createdRawKey, setCreatedRawKey] = useState(null);
  const [keysError, setKeysError] = useState(null);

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
    if (!token || !selectedId) {
      setKeys([]);
      setKeysLoading(false);
      setCreatedRawKey(null);
      return;
    }
    let cancelled = false;
    setKeysLoading(true);
    setKeysError(null);
    setCreatedRawKey(null);

    listIngestKeys(token, selectedId)
      .then((loaded) => {
        if (!cancelled) setKeys(loaded);
      })
      .catch((err) => {
        if (!cancelled) handleRequestError(err, setKeysError, "Could not load keys.");
      })
      .finally(() => {
        if (!cancelled) setKeysLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, selectedId, handleRequestError]);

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
      setKeys((prev) =>
        prev.map((item) => (item.id === keyId ? { ...item, revokedAt: revoked.revokedAt } : item))
      );
    } catch (err) {
      handleRequestError(err, setKeysError, "Could not revoke ingest key.");
    } finally {
      setKeysMutating(false);
    }
  }

  async function createProjectBoolean(name) {
    const created = await handleCreateProject(name);
    return Boolean(created);
  }

  return {
    ...workspace,
    keys,
    keysLoading,
    keysMutating,
    createdRawKey,
    setCreatedRawKey,
    keysError,
    handleCreateProject: createProjectBoolean,
    handleCreateKey,
    handleRevokeKey
  };
}
