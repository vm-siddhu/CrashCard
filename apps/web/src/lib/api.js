// Re-export existing validated TypeScript helpers and provide auth/project fetch calls.
export {
  createDebugCard,
  createFixMemory,
  deleteDebugCard,
  deleteFixMemory,
  fetchDebugCard,
  getCardDeleteToken,
  listFixMemories,
  matchFixMemories,
  removeCardDeleteToken,
  requestAiDiagnosis,
  saveCardDeleteToken,
  sendFixMemoryFeedback
} from "./api.ts";

export {
  createIncidentFix,
  getIncidentDetail,
  listFailedJobs,
  listIncidents,
  retryFailedJob,
  sendTestIngestEvent,
  updateIncidentStatus
} from "./incidentsApi.js";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:4000"
).replace(/\/+$/, "");

async function apiFetch(path, options = {}, token = null) {
  const headers = { ...(options.headers || {}) };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const message = payload?.error?.message || `Request failed (${response.status})`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return payload;
}

export async function signUpAccount(email, password) {
  const data = await apiFetch("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });
  if (!data?.user?.id) throw new Error("Unexpected response from /api/auth/signup");
  return data;
}

export async function signInAccount(email, password) {
  const data = await apiFetch("/api/auth/signin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });
  if (!data?.accessToken || !data?.user?.id) throw new Error("Unexpected response from /api/auth/signin");
  return data;
}

export async function fetchCurrentUser(token) {
  const data = await apiFetch("/api/auth/me", { method: "GET" }, token);
  if (!data?.user?.id) throw new Error("Unexpected response from /api/auth/me");
  return data.user;
}

export async function listProjects(token) {
  const data = await apiFetch("/api/projects", { method: "GET" }, token);
  if (!Array.isArray(data?.projects)) throw new Error("Unexpected response from /api/projects");
  return data.projects;
}

export async function createProject(token, name) {
  const data = await apiFetch(
    "/api/projects",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name })
    },
    token
  );
  if (!data?.project?.id) throw new Error("Unexpected response from POST /api/projects");
  return data.project;
}

export async function listIngestKeys(token, projectId) {
  const data = await apiFetch(`/api/projects/${encodeURIComponent(projectId)}/keys`, { method: "GET" }, token);
  if (!Array.isArray(data?.keys)) throw new Error("Unexpected response from /api/projects/:id/keys");
  return data.keys;
}

export async function createIngestKey(token, projectId, label) {
  const data = await apiFetch(
    `/api/projects/${encodeURIComponent(projectId)}/keys`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label })
    },
    token
  );
  if (!data?.key?.id || typeof data?.rawKey !== "string") {
    throw new Error("Unexpected response from POST /api/projects/:id/keys");
  }
  return data;
}

export async function revokeIngestKey(token, projectId, keyId) {
  const data = await apiFetch(
    `/api/projects/${encodeURIComponent(projectId)}/keys/${encodeURIComponent(keyId)}`,
    { method: "DELETE" },
    token
  );
  if (!data?.revoked?.id) throw new Error("Unexpected response from DELETE /api/projects/:id/keys");
  return data.revoked;
}
