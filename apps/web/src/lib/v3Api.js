const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:4000"
).replace(/\/+$/, "");

async function v3Fetch(path, options = {}, token = null) {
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

export function fetchOverview(token, { projectId, range = "7d" } = {}) {
  const params = new URLSearchParams({ range });
  if (projectId) params.set("projectId", projectId);
  return v3Fetch(`/api/overview?${params.toString()}`, { method: "GET" }, token);
}

export function listAlerts(token, projectId) {
  return v3Fetch(`/api/alerts?projectId=${encodeURIComponent(projectId)}`, { method: "GET" }, token);
}

export function createAlertRule(token, body) {
  return v3Fetch("/api/alerts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  }, token);
}

export function updateAlertRule(token, ruleId, patch) {
  return v3Fetch(`/api/alerts/${encodeURIComponent(ruleId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch)
  }, token);
}

export function deleteAlertRule(token, ruleId) {
  return v3Fetch(`/api/alerts/${encodeURIComponent(ruleId)}`, { method: "DELETE" }, token);
}

export function sendAlertRuleTest(token, ruleId) {
  return v3Fetch(`/api/alerts/${encodeURIComponent(ruleId)}/test`, { method: "POST" }, token);
}

export function fetchAuditLogs(token, { projectId, action, q, days = 30, limit = 50 } = {}) {
  const params = new URLSearchParams({ days: String(days), limit: String(limit) });
  if (projectId) params.set("projectId", projectId);
  if (action) params.set("action", action);
  if (q) params.set("q", q);
  return v3Fetch(`/api/audit-logs?${params.toString()}`, { method: "GET" }, token);
}

export async function downloadAuditExport(token, { projectId, action, q, days = 30, format = "csv" } = {}) {
  const params = new URLSearchParams({ days: String(days), format });
  if (projectId) params.set("projectId", projectId);
  if (action) params.set("action", action);
  if (q) params.set("q", q);
  const response = await fetch(`${API_BASE_URL}/api/audit-logs/export?${params.toString()}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!response.ok) {
    const error = new Error(`Export failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  const text = await response.text();
  const mime = format === "csv" ? "text/csv;charset=utf-8" : "application/json;charset=utf-8";
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `crashcard-audit-${new Date().toISOString().slice(0, 10)}.${format}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
