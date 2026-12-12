import { getSupabaseAdminClient } from "../lib/supabase.js";
import { HttpError } from "../middleware/errorHandler.js";

function mapDbError(error, fallbackMessage) {
  console.error("Projects DB error:", error?.code || "UNKNOWN");
  return new HttpError(500, "DATABASE_ERROR", fallbackMessage);
}

export async function listProjectsForUser(env, userId) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("project_members")
    .select("role, projects ( id, name, created_by, created_at )")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw mapDbError(error, "Could not load projects.");

  return (data || [])
    .filter((row) => row.projects)
    .map((row) => ({
      id: row.projects.id,
      name: row.projects.name,
      createdBy: row.projects.created_by,
      createdAt: row.projects.created_at,
      role: row.role
    }));
}

export async function createProjectWithOwner(env, name, userId) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase.rpc("create_project_with_owner", {
    p_name: name,
    p_user_id: userId
  });

  if (error || !Array.isArray(data) || !data[0]) {
    throw mapDbError(error, "Could not create project.");
  }

  const row = data[0];
  return {
    id: row.id,
    name: row.name,
    createdBy: row.created_by,
    createdAt: row.created_at,
    role: row.role
  };
}

export async function getMembership(env, projectId, userId) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("project_members")
    .select("project_id, user_id, role")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw mapDbError(error, "Could not verify project membership.");
  return data;
}

export async function listKeysForProject(env, projectId) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("ingest_keys")
    .select("id, project_id, label, key_prefix, created_at, revoked_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });

  if (error) throw mapDbError(error, "Could not load ingest keys.");

  return (data || []).map((row) => ({
    id: row.id,
    projectId: row.project_id,
    label: row.label,
    keyPrefix: row.key_prefix,
    createdAt: row.created_at,
    revokedAt: row.revoked_at
  }));
}

export async function insertIngestKey(env, { projectId, label, keyPrefix, keyHash, userId }) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("ingest_keys")
    .insert({
      project_id: projectId,
      label,
      key_prefix: keyPrefix,
      key_hash: keyHash,
      created_by: userId
    })
    .select("id, project_id, label, key_prefix, created_at, revoked_at")
    .single();

  if (error || !data) throw mapDbError(error, "Could not create ingest key.");

  return {
    id: data.id,
    projectId: data.project_id,
    label: data.label,
    keyPrefix: data.key_prefix,
    createdAt: data.created_at,
    revokedAt: data.revoked_at
  };
}

export async function revokeKeyInProject(env, projectId, keyId) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("ingest_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", keyId)
    .eq("project_id", projectId)
    .is("revoked_at", null)
    .select("id, revoked_at")
    .maybeSingle();

  if (error) throw mapDbError(error, "Could not revoke ingest key.");
  if (!data) return null;
  return {
    id: data.id,
    revokedAt: data.revoked_at
  };
}
