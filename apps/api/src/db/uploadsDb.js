import { getSupabaseAdminClient } from "../lib/supabase.js";
import { HttpError } from "../middleware/errorHandler.js";

function mapDbError(error, fallbackMessage) {
  console.error("Uploads DB error:", error?.code || "UNKNOWN");
  return new HttpError(500, "DATABASE_ERROR", fallbackMessage);
}

export async function createUploadRecord(env, { projectId, userId, totalParts, fileSizeBytes }) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("uploads")
    .insert({
      project_id: projectId,
      created_by: userId,
      status: "uploading",
      total_parts: totalParts,
      done_parts: 0,
      file_size_bytes: fileSizeBytes
    })
    .select("id, project_id, status, total_parts, done_parts, file_size_bytes, error, created_at, updated_at")
    .single();

  if (error || !data) throw mapDbError(error, "Could not create upload record.");
  return data;
}

export async function getUploadById(env, uploadId) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("uploads")
    .select("id, project_id, status, total_parts, done_parts, file_size_bytes, error, created_at, updated_at")
    .eq("id", uploadId)
    .maybeSingle();

  if (error) throw mapDbError(error, "Could not load upload status.");
  return data;
}

export async function updateUploadRecord(env, uploadId, fields) {
  const supabase = getSupabaseAdminClient(env);
  const { error } = await supabase
    .from("uploads")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", uploadId);

  if (error) throw mapDbError(error, "Could not update upload progress.");
}

export async function ingestUploadGroupTx(env, params) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase.rpc("ingest_upload_incident_group", {
    p_project_id: params.projectId,
    p_event_id: params.eventId,
    p_fingerprint: params.fingerprint,
    p_title: params.title,
    p_severity: params.severity,
    p_message: params.message,
    p_stack: params.stack || null,
    p_occurred_at: params.occurredAt,
    p_count: params.count,
    p_cause: params.cause || null
  });

  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) throw mapDbError(error, "Could not save grouped upload incident.");
  return {
    incidentId: row.incident_id,
    deduplicated: Boolean(row.deduplicated),
    isNew: Boolean(row.is_new),
    incidentCount: Number(row.incident_count || 0)
  };
}

export async function listStaleUnfinishedUploads(env) {
  const supabase = getSupabaseAdminClient(env);
  const cutoffIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("uploads")
    .select("id, project_id, total_parts")
    .neq("status", "completed")
    .lt("created_at", cutoffIso)
    .limit(100);

  if (error) throw mapDbError(error, "Could not list stale uploads.");
  return data || [];
}

export async function runDatabaseRetentionCleanup(env) {
  const supabase = getSupabaseAdminClient(env);
  const { error: uploadErr } = await supabase.rpc("cleanup_old_uploads");
  if (uploadErr) console.error("cleanup_old_uploads failed:", uploadErr.code || "UNKNOWN");
  const { error: eventsErr } = await supabase.rpc("cleanup_old_events");
  if (eventsErr) console.error("cleanup_old_events failed:", eventsErr.code || "UNKNOWN");
}
