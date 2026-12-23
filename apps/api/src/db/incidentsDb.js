import { getSupabaseAdminClient } from "../lib/supabase.js";
import { HttpError } from "../middleware/errorHandler.js";

function mapDbError(error, fallbackMessage) {
  console.error("Incidents DB error:", error?.code || "UNKNOWN");
  return new HttpError(500, "DATABASE_ERROR", fallbackMessage);
}

function formatIncident(row) {
  return {
    id: row.id,
    projectId: row.project_id,
    fingerprint: row.fingerprint,
    title: row.title,
    severity: row.severity,
    status: row.status,
    firstSeen: row.first_seen,
    lastSeen: row.last_seen,
    count: row.count,
    cause: row.cause || null
  };
}

export async function listIncidentsForProject(env, projectId, { status, severity, limit, offset }) {
  const supabase = getSupabaseAdminClient(env);
  let query = supabase
    .from("incidents")
    .select("id, project_id, fingerprint, title, severity, status, first_seen, last_seen, count", {
      count: "exact"
    })
    .eq("project_id", projectId)
    .order("last_seen", { ascending: false })
    .range(offset, offset + limit - 1);

  if (status) query = query.eq("status", status);
  if (severity) query = query.eq("severity", severity);

  const { data, error, count } = await query;
  if (error) throw mapDbError(error, "Could not load incidents.");

  return {
    incidents: (data || []).map(formatIncident),
    total: Number(count || 0)
  };
}

export async function getIncidentById(env, incidentId) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("incidents")
    .select("id, project_id, fingerprint, title, severity, status, first_seen, last_seen, count, cause")
    .eq("id", incidentId)
    .maybeSingle();

  if (error) throw mapDbError(error, "Could not load incident.");
  return data ? formatIncident(data) : null;
}

export async function listEventsForIncident(env, incidentId, projectId) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("events")
    .select("id, incident_id, message, stack, request_id, release_id, occurred_at")
    .eq("incident_id", incidentId)
    .eq("project_id", projectId)
    .order("occurred_at", { ascending: false })
    .limit(20);

  if (error) throw mapDbError(error, "Could not load incident events.");
  return (data || []).map((row) => ({
    id: row.id,
    incidentId: row.incident_id,
    message: row.message,
    stack: row.stack,
    requestId: row.request_id,
    releaseId: row.release_id,
    occurredAt: row.occurred_at
  }));
}

export async function updateIncidentStatus(env, incidentId, projectId, status) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("incidents")
    .update({ status })
    .eq("id", incidentId)
    .eq("project_id", projectId)
    .select("id, project_id, fingerprint, title, severity, status, first_seen, last_seen, count, cause")
    .maybeSingle();

  if (error) {
    if (error.code === "23514" && status === "investigating") {
      throw new HttpError(400, "MIGRATION_REQUIRED", "Run migration 005_incident_investigating_status.sql to use the 'investigating' status.");
    }
    throw mapDbError(error, "Could not update incident status.");
  }
  return data ? formatIncident(data) : null;
}

export async function listFixesForIncident(env, incidentId, projectId) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("incident_fixes")
    .select("id, incident_id, note, author_id, author_email, created_at")
    .eq("incident_id", incidentId)
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });

  if (error) throw mapDbError(error, "Could not load team fixes.");
  return (data || []).map((row) => ({
    id: row.id,
    incidentId: row.incident_id,
    note: row.note,
    authorId: row.author_id,
    authorEmail: row.author_email || "Team member",
    createdAt: row.created_at
  }));
}

export async function insertIncidentFix(env, { incidentId, projectId, note, authorId, authorEmail }) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("incident_fixes")
    .insert({
      incident_id: incidentId,
      project_id: projectId,
      note,
      author_id: authorId,
      author_email: authorEmail || null
    })
    .select("id, incident_id, note, author_id, author_email, created_at")
    .single();

  if (error || !data) throw mapDbError(error, "Could not save team fix.");
  return {
    id: data.id,
    incidentId: data.incident_id,
    note: data.note,
    authorId: data.author_id,
    authorEmail: data.author_email || "Team member",
    createdAt: data.created_at
  };
}
