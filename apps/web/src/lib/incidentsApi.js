const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:4000"
).replace(/\/+$/, "");

async function apiJson(path, options = {}, token = null) {
  const headers = { ...(options.headers || {}) };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(payload?.error?.message || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

export async function listIncidents(token, projectId, { status, severity, limit = 20, offset = 0 } = {}) {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (status) params.set("status", status);
  if (severity) params.set("severity", severity);
  const data = await apiJson(
    `/api/projects/${encodeURIComponent(projectId)}/incidents?${params.toString()}`,
    { method: "GET" },
    token
  );
  if (!Array.isArray(data?.incidents)) throw new Error("Unexpected response from /incidents");
  return data;
}

export async function getIncidentDetail(token, incidentId) {
  const data = await apiJson(`/api/incidents/${encodeURIComponent(incidentId)}`, { method: "GET" }, token);
  if (!data?.incident?.id) throw new Error("Unexpected response from /api/incidents/:id");
  return data;
}

export async function updateIncidentStatus(token, incidentId, status) {
  const data = await apiJson(
    `/api/incidents/${encodeURIComponent(incidentId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status })
    },
    token
  );
  if (!data?.incident?.id) throw new Error("Unexpected response from PATCH /api/incidents/:id");
  return data.incident;
}

export async function listFailedJobs(token, projectId) {
  const data = await apiJson(`/api/projects/${encodeURIComponent(projectId)}/failed-jobs`, { method: "GET" }, token);
  if (!Array.isArray(data?.jobs)) throw new Error("Unexpected response from /failed-jobs");
  return data.jobs;
}

export async function retryFailedJob(token, projectId, jobId) {
  const data = await apiJson(
    `/api/projects/${encodeURIComponent(projectId)}/failed-jobs/${encodeURIComponent(jobId)}/retry`,
    { method: "POST" },
    token
  );
  if (!data?.retried?.id) throw new Error("Unexpected response from /failed-jobs/:id/retry");
  return data.retried;
}

export async function sendTestIngestEvent(ingestKey) {
  const eventId = crypto.randomUUID();
  return apiJson("/api/ingest/events", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Ingest-Key": ingestKey
    },
    body: JSON.stringify({
      events: [
        {
          eventId,
          severity: "ERROR",
          message: "Test error from CrashCard Settings: connect ECONNREFUSED 127.0.0.1:5432",
          requestId: `test-${eventId.slice(0, 8)}`,
          occurredAt: new Date().toISOString()
        }
      ]
    })
  });
}

export async function createIncidentFix(token, incidentId, note) {
  const data = await apiJson(
    `/api/incidents/${encodeURIComponent(incidentId)}/fixes`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note })
    },
    token
  );
  if (!data?.fix?.id) throw new Error("Unexpected response from POST /api/incidents/:id/fixes");
  return data.fix;
}
