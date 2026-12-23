import { getSupabaseAdminClient } from "../lib/supabase.js";
import { HttpError } from "../middleware/errorHandler.js";

function mapDbError(error, fallbackMessage) {
  console.error("Audit DB error:", error?.code || "UNKNOWN");
  return new HttpError(500, "DATABASE_ERROR", fallbackMessage);
}

export async function insertAuditLog(env, entry) {
  const supabase = getSupabaseAdminClient(env);
  const { error } = await supabase.from("audit_logs").insert({
    project_id: entry.projectId || null,
    actor_user_id: entry.actorUserId,
    actor_email: entry.actorEmail,
    action: entry.action,
    resource_type: entry.resourceType,
    resource_id: entry.resourceId || null,
    summary: entry.summary,
    metadata: entry.metadata || {}
  });
  if (error) throw new Error(error.code || "AUDIT_INSERT_FAILED");
}

export async function queryAuditLogs(env, { userId, allowedProjectIds, projectId, action, q, days, limit }) {
  const supabase = getSupabaseAdminClient(env);
  const sinceIso = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  let query = supabase
    .from("audit_logs")
    .select("id, project_id, actor_user_id, actor_email, action, resource_type, resource_id, summary, metadata, created_at")
    .gte("created_at", sinceIso)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (projectId) {
    query = query.eq("project_id", projectId);
  } else if (allowedProjectIds.length > 0) {
    query = query.or(`project_id.in.(${allowedProjectIds.join(",")}),actor_user_id.eq.${userId}`);
  } else {
    query = query.eq("actor_user_id", userId);
  }

  if (action) {
    query = query.like("action", `${action}%`);
  }

  const { data, error } = await query;
  if (error) throw mapDbError(error, "Could not load audit log.");

  const search = (q || "").trim().toLowerCase();
  return (data || [])
    .filter((row) => {
      if (!search) return true;
      return (
        row.summary.toLowerCase().includes(search) ||
        row.actor_email.toLowerCase().includes(search) ||
        row.action.toLowerCase().includes(search)
      );
    })
    .map((row) => ({
      id: row.id,
      projectId: row.project_id,
      actorUserId: row.actor_user_id,
      actorEmail: row.actor_email,
      action: row.action,
      resourceType: row.resource_type,
      resourceId: row.resource_id,
      summary: row.summary,
      metadata: row.metadata || {},
      createdAt: row.created_at
    }));
}
