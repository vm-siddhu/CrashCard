import { getSupabaseAdminClient } from "../lib/supabase.js";
import { HttpError } from "../middleware/errorHandler.js";

function mapDbError(error, fallbackMessage) {
  console.error("Alerts DB error:", error?.code || "UNKNOWN");
  return new HttpError(500, "DATABASE_ERROR", fallbackMessage);
}

const RULE_COLUMNS =
  "id, project_id, name, enabled, severity_min, threshold_count, window_minutes, cooldown_minutes, channel_type, webhook_url, last_triggered_at, created_by, created_at, updated_at";

export function formatAlertRule(row) {
  return {
    id: row.id,
    projectId: row.project_id,
    name: row.name,
    enabled: Boolean(row.enabled),
    severityMin: row.severity_min,
    thresholdCount: Number(row.threshold_count),
    windowMinutes: Number(row.window_minutes),
    cooldownMinutes: Number(row.cooldown_minutes),
    channelType: row.channel_type,
    webhookUrl: row.webhook_url,
    lastTriggeredAt: row.last_triggered_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export async function listRulesForProject(env, projectId) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("alert_rules")
    .select(RULE_COLUMNS)
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });
  if (error) throw mapDbError(error, "Could not load alert rules.");
  return (data || []).map(formatAlertRule);
}

export async function listEnabledRulesForProject(env, projectId) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("alert_rules")
    .select(RULE_COLUMNS)
    .eq("project_id", projectId)
    .eq("enabled", true);
  if (error) return [];
  return data || [];
}

export async function getRuleById(env, ruleId) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("alert_rules")
    .select(RULE_COLUMNS)
    .eq("id", ruleId)
    .maybeSingle();
  if (error) throw mapDbError(error, "Could not load alert rule.");
  return data;
}

export async function insertAlertRule(env, fields) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("alert_rules")
    .insert({
      project_id: fields.projectId,
      name: fields.name,
      enabled: fields.enabled,
      severity_min: fields.severityMin,
      threshold_count: fields.thresholdCount,
      window_minutes: fields.windowMinutes,
      cooldown_minutes: fields.cooldownMinutes,
      channel_type: fields.channelType,
      webhook_url: fields.webhookUrl,
      created_by: fields.userId
    })
    .select(RULE_COLUMNS)
    .single();
  if (error || !data) throw mapDbError(error, "Could not create alert rule.");
  return formatAlertRule(data);
}

export async function updateAlertRule(env, ruleId, patch) {
  const supabase = getSupabaseAdminClient(env);
  const dbPatch = { updated_at: new Date().toISOString() };
  if (patch.name !== undefined) dbPatch.name = patch.name;
  if (patch.enabled !== undefined) dbPatch.enabled = patch.enabled;
  if (patch.severityMin !== undefined) dbPatch.severity_min = patch.severityMin;
  if (patch.thresholdCount !== undefined) dbPatch.threshold_count = patch.thresholdCount;
  if (patch.windowMinutes !== undefined) dbPatch.window_minutes = patch.windowMinutes;
  if (patch.cooldownMinutes !== undefined) dbPatch.cooldown_minutes = patch.cooldownMinutes;
  if (patch.channelType !== undefined) dbPatch.channel_type = patch.channelType;
  if (patch.webhookUrl !== undefined) dbPatch.webhook_url = patch.webhookUrl;

  const { data, error } = await supabase
    .from("alert_rules")
    .update(dbPatch)
    .eq("id", ruleId)
    .select(RULE_COLUMNS)
    .maybeSingle();
  if (error) throw mapDbError(error, "Could not update alert rule.");
  return data ? formatAlertRule(data) : null;
}

export async function deleteAlertRule(env, ruleId) {
  const supabase = getSupabaseAdminClient(env);
  const { error } = await supabase.from("alert_rules").delete().eq("id", ruleId);
  if (error) throw mapDbError(error, "Could not delete alert rule.");
}

export async function listDeliveriesForProject(env, projectId) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("alert_deliveries")
    .select("id, rule_id, project_id, incident_id, status, http_status, error_message, payload_summary, is_test, created_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(25);
  if (error) throw mapDbError(error, "Could not load alert deliveries.");
  return (data || []).map((row) => ({
    id: row.id,
    ruleId: row.rule_id,
    projectId: row.project_id,
    incidentId: row.incident_id,
    status: row.status,
    httpStatus: row.http_status,
    errorMessage: row.error_message,
    payloadSummary: row.payload_summary,
    isTest: Boolean(row.is_test),
    createdAt: row.created_at
  }));
}

export async function insertAlertDelivery(env, entry) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("alert_deliveries")
    .insert({
      rule_id: entry.ruleId,
      project_id: entry.projectId,
      incident_id: entry.incidentId || null,
      status: entry.status,
      http_status: entry.httpStatus ?? null,
      error_message: entry.errorMessage || null,
      payload_summary: entry.payloadSummary || "",
      is_test: Boolean(entry.isTest)
    })
    .select("id, rule_id, project_id, incident_id, status, http_status, error_message, payload_summary, is_test, created_at")
    .single();
  if (error) return null;
  return {
    id: data.id,
    ruleId: data.rule_id,
    status: data.status,
    httpStatus: data.http_status,
    errorMessage: data.error_message,
    payloadSummary: data.payload_summary,
    isTest: Boolean(data.is_test),
    createdAt: data.created_at
  };
}

export async function claimAlertRuleTrigger(env, ruleId) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase.rpc("claim_alert_rule_trigger", { p_rule_id: ruleId });
  if (error || !Array.isArray(data) || !data[0]) return null;
  return data[0];
}

export async function countAlertWindowEvents(env, projectId, severities, windowMinutes) {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase.rpc("count_alert_window_events", {
    p_project_id: projectId,
    p_severities: severities,
    p_window_minutes: windowMinutes
  });
  if (error) return 0;
  return Number(data || 0);
}

export async function getProjectNameById(env, projectId) {
  const supabase = getSupabaseAdminClient(env);
  const { data } = await supabase.from("projects").select("name").eq("id", projectId).maybeSingle();
  return data?.name || "Project";
}
