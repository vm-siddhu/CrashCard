import { getSupabaseAdminClient } from "../lib/supabase.js";
import { HttpError } from "../middleware/errorHandler.js";

function mapDbError(error, fallbackMessage) {
  console.error("Releases DB error:", error?.code || "UNKNOWN");
  return new HttpError(500, "DATABASE_ERROR", fallbackMessage);
}

function formatRelease(row) {
  return {
    id: row.id,
    projectId: row.project_id,
    version: row.version,
    commitSha: row.commit_sha || null,
    changedFiles: Array.isArray(row.changed_files) ? row.changed_files : [],
    deployedAt: row.deployed_at
  };
}

export async function insertRelease(env, { projectId, version, commitSha, changedFiles, deployedAt }) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("releases")
    .insert({
      project_id: projectId,
      version,
      commit_sha: commitSha || null,
      changed_files: changedFiles,
      deployed_at: deployedAt
    })
    .select("id, project_id, version, commit_sha, changed_files, deployed_at")
    .single();

  if (error || !data) throw mapDbError(error, "Could not save release.");
  return formatRelease(data);
}

export async function findReleaseForEvent(env, projectId, version, occurredAt) {
  const supabase = getSupabaseAdminClient(env);
  let query = supabase
    .from("releases")
    .select("id")
    .eq("project_id", projectId)
    .order("deployed_at", { ascending: false })
    .limit(1);

  if (version) {
    query = query.eq("version", version);
  } else {
    query = query.lte("deployed_at", occurredAt);
  }

  const { data, error } = await query.maybeSingle();
  if (error) return null;
  return data?.id || null;
}

export async function listReleasesForProject(env, projectId) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("releases")
    .select("id, version, deployed_at")
    .eq("project_id", projectId)
    .order("deployed_at", { ascending: false })
    .limit(50);

  if (error) return [];
  return data || [];
}

export async function getIncidentRelease(env, projectId, releaseId, beforeIso) {
  const supabase = getSupabaseAdminClient(env);
  if (releaseId) {
    const { data, error } = await supabase
      .from("releases")
      .select("id, project_id, version, commit_sha, changed_files, deployed_at")
      .eq("id", releaseId)
      .eq("project_id", projectId)
      .maybeSingle();
    if (!error && data) return formatRelease(data);
  }

  const { data, error } = await supabase
    .from("releases")
    .select("id, project_id, version, commit_sha, changed_files, deployed_at")
    .eq("project_id", projectId)
    .lte("deployed_at", beforeIso)
    .order("deployed_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) return null;
  return formatRelease(data);
}

export async function listSurroundingEvents(env, projectId, fromIso, toIso) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("events")
    .select("id, incident_id, message, request_id, occurred_at")
    .eq("project_id", projectId)
    .gte("occurred_at", fromIso)
    .lte("occurred_at", toIso)
    .order("occurred_at", { ascending: true })
    .limit(20);

  if (error) return [];
  return data || [];
}

export async function listEventsByRequestIds(env, projectId, requestIds) {
  if (!requestIds.length) return [];
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("events")
    .select("id, incident_id, message, stack, request_id, occurred_at")
    .eq("project_id", projectId)
    .in("request_id", requestIds.slice(0, 10))
    .order("occurred_at", { ascending: true })
    .limit(30);

  if (error) return [];
  return (data || []).map((row) => ({
    id: row.id,
    incidentId: row.incident_id,
    message: row.message,
    stack: row.stack,
    requestId: row.request_id,
    occurredAt: row.occurred_at
  }));
}
