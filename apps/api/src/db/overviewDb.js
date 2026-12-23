import { getSupabaseAdminClient } from "../lib/supabase.js";
import { HttpError } from "../middleware/errorHandler.js";

function mapDbError(error, fallbackMessage) {
  console.error("Overview DB error:", error?.code || "UNKNOWN");
  return new HttpError(500, "DATABASE_ERROR", fallbackMessage);
}

export async function loadOverviewIncidents(env, projectIds, sinceIso) {
  if (projectIds.length === 0) return [];
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("incidents")
    .select("id, project_id, title, severity, status, count, first_seen, last_seen")
    .in("project_id", projectIds)
    .gte("last_seen", sinceIso)
    .order("last_seen", { ascending: false })
    .limit(500);

  if (error) throw mapDbError(error, "Could not load overview incidents.");
  return data || [];
}

export async function loadOverviewEvents(env, projectIds, sinceIso) {
  if (projectIds.length === 0) return [];
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("events")
    .select("occurred_at, incidents!inner ( severity )")
    .in("project_id", projectIds)
    .gte("occurred_at", sinceIso)
    .order("occurred_at", { ascending: true })
    .limit(2000);

  if (error) throw mapDbError(error, "Could not load overview timeline events.");
  return (data || []).map((row) => ({
    occurredAt: row.occurred_at,
    severity: row.incidents?.severity || "ERROR"
  }));
}
