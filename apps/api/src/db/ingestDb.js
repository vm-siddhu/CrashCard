import { getSupabaseAdminClient } from "../lib/supabase.js";
import { HttpError } from "../middleware/errorHandler.js";

function mapDbError(error, fallbackMessage) {
  console.error("Ingest DB error:", error?.code || "UNKNOWN");
  return new HttpError(500, "DATABASE_ERROR", fallbackMessage);
}

export async function findActiveKeyByHash(env, keyHash) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("ingest_keys")
    .select("id, project_id")
    .eq("key_hash", keyHash)
    .is("revoked_at", null)
    .maybeSingle();

  if (error) throw mapDbError(error, "Could not verify ingest key.");
  return data ? { keyId: data.id, projectId: data.project_id } : null;
}

export async function checkAndIncrementRateWindow(env, projectId, increment, limit) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase.rpc("check_and_increment_rate_window", {
    p_project_id: projectId,
    p_increment: increment,
    p_limit: limit
  });

  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) throw mapDbError(error, "Could not check project rate window.");
  return {
    allowed: Boolean(row.allowed),
    retryAfterSeconds: Number(row.retry_after_seconds || 60)
  };
}

export async function ingestErrorEventTx(env, params) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase.rpc("ingest_error_event", {
    p_project_id: params.projectId,
    p_event_id: params.eventId,
    p_fingerprint: params.fingerprint,
    p_title: params.title,
    p_severity: params.severity,
    p_message: params.message,
    p_stack: params.stack || null,
    p_request_id: params.requestId || null,
    p_occurred_at: params.occurredAt,
    p_cause: params.cause || null,
    p_release_id: params.releaseId || null
  });

  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) throw mapDbError(error, "Could not store ingested error event.");
  return {
    incidentId: row.incident_id,
    deduplicated: Boolean(row.deduplicated),
    isNew: Boolean(row.is_new),
    incidentCount: Number(row.incident_count || 0)
  };
}

export async function updateIncidentCause(env, incidentId, projectId, cause) {
  const supabase = getSupabaseAdminClient(env);
  const { error } = await supabase
    .from("incidents")
    .update({ cause })
    .eq("id", incidentId)
    .eq("project_id", projectId)
    .is("cause", null);

  if (error) throw mapDbError(error, "Could not save incident explanation.");
}

export async function findIncidentMissingCause(env, projectId, fingerprint) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("incidents")
    .select("id")
    .eq("project_id", projectId)
    .eq("fingerprint", fingerprint)
    .is("cause", null)
    .maybeSingle();

  if (error || !data) return null;
  return data.id;
}

export async function insertFailedJob(env, { projectId, bossJobId, payload, errorMessage }) {
  const supabase = getSupabaseAdminClient(env);
  const { error } = await supabase.from("failed_ingest_jobs").insert({
    project_id: projectId,
    boss_job_id: bossJobId || null,
    payload,
    error_message: String(errorMessage || "Job failed").slice(0, 500)
  });

  if (error) throw mapDbError(error, "Could not record failed ingest job.");
}

export async function listFailedJobsForProject(env, projectId) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("failed_ingest_jobs")
    .select("id, project_id, boss_job_id, error_message, status, created_at, retried_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) throw mapDbError(error, "Could not load failed jobs.");
  return (data || []).map((row) => ({
    id: row.id,
    projectId: row.project_id,
    bossJobId: row.boss_job_id,
    errorMessage: row.error_message,
    status: row.status,
    createdAt: row.created_at,
    retriedAt: row.retried_at
  }));
}

export async function takeFailedJobForRetry(env, projectId, jobId) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("failed_ingest_jobs")
    .update({ status: "retried", retried_at: new Date().toISOString() })
    .eq("id", jobId)
    .eq("project_id", projectId)
    .eq("status", "failed")
    .select("id, project_id, payload")
    .maybeSingle();

  if (error) throw mapDbError(error, "Could not retry failed job.");
  return data;
}
