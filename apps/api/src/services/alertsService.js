import {
  claimAlertRuleTrigger,
  countAlertWindowEvents,
  deleteAlertRule,
  getProjectNameById,
  getRuleById,
  insertAlertDelivery,
  insertAlertRule,
  listDeliveriesForProject,
  listEnabledRulesForProject,
  listRulesForProject,
  updateAlertRule
} from "../db/alertsDb.js";
import { getMembership } from "../db/projectsDb.js";
import { HttpError } from "../middleware/errorHandler.js";
import { recordAuditEvent } from "./auditService.js";
import { formatWebhookPayload } from "./webhookFormatter.js";
import { assertSafeResolvedTarget, validateWebhookUrl } from "./webhookValidator.js";

const SEVERITY_RANK = { INFO: 0, WARN: 1, ERROR: 2, FATAL: 3 };

function severitiesMeetingMin(minSev) {
  const minRank = SEVERITY_RANK[minSev] ?? 2;
  return Object.entries(SEVERITY_RANK)
    .filter(([, rank]) => rank >= minRank)
    .map(([sev]) => sev);
}

async function requireMember(env, projectId, userId) {
  const member = await getMembership(env, projectId, userId);
  if (!member) throw new HttpError(404, "NOT_FOUND", "Project or alert rule not found.");
  return member;
}

export async function sendWebhookWithRetry(webhookUrl, body, env) {
  const parsed = validateWebhookUrl(webhookUrl, env);
  await assertSafeResolvedTarget(parsed);

  let lastResult = { ok: false, httpStatus: null, error: "Request failed" };
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(parsed.toString(), {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json", "User-Agent": "CrashCard-Alerts/1.0" },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      clearTimeout(timer);
      if (res.ok) return { ok: true, httpStatus: res.status, error: null };
      lastResult = { ok: false, httpStatus: res.status, error: `HTTP ${res.status}` };
      if (res.status < 500) break;
    } catch (err) {
      clearTimeout(timer);
      lastResult = {
        ok: false,
        httpStatus: null,
        error: err instanceof Error ? err.message.slice(0, 180) : "Webhook request failed"
      };
    }
  }
  return lastResult;
}

export async function listProjectAlerts(env, projectId, userId) {
  await requireMember(env, projectId, userId);
  const [rules, deliveries] = await Promise.all([
    listRulesForProject(env, projectId),
    listDeliveriesForProject(env, projectId)
  ]);
  return { rules, deliveries };
}

export async function createProjectAlertRule(env, user, input) {
  await requireMember(env, input.projectId, user.id);
  validateWebhookUrl(input.webhookUrl, env);
  const rule = await insertAlertRule(env, { ...input, userId: user.id });
  await recordAuditEvent(env, {
    projectId: rule.projectId,
    actorUserId: user.id,
    actorEmail: user.email,
    action: "alert_rule.created",
    resourceType: "alert_rule",
    resourceId: rule.id,
    summary: `Created ${rule.channelType} alert rule "${rule.name}" (${rule.severityMin}+)`,
    metadata: { channelType: rule.channelType, severityMin: rule.severityMin }
  });
  return rule;
}

export async function updateProjectAlertRule(env, ruleId, user, patch) {
  const existing = await getRuleById(env, ruleId);
  if (!existing) throw new HttpError(404, "NOT_FOUND", "Alert rule not found.");
  await requireMember(env, existing.project_id, user.id);
  if (patch.webhookUrl !== undefined) validateWebhookUrl(patch.webhookUrl, env);

  const updated = await updateAlertRule(env, ruleId, patch);
  await recordAuditEvent(env, {
    projectId: existing.project_id,
    actorUserId: user.id,
    actorEmail: user.email,
    action: "alert_rule.updated",
    resourceType: "alert_rule",
    resourceId: ruleId,
    summary: `Updated alert rule "${updated?.name || existing.name}"${patch.enabled !== undefined ? ` (${patch.enabled ? "enabled" : "disabled"})` : ""}`
  });
  return updated;
}

export async function deleteProjectAlertRule(env, ruleId, user) {
  const existing = await getRuleById(env, ruleId);
  if (!existing) throw new HttpError(404, "NOT_FOUND", "Alert rule not found.");
  await requireMember(env, existing.project_id, user.id);
  await deleteAlertRule(env, ruleId);
  await recordAuditEvent(env, {
    projectId: existing.project_id,
    actorUserId: user.id,
    actorEmail: user.email,
    action: "alert_rule.deleted",
    resourceType: "alert_rule",
    resourceId: ruleId,
    summary: `Deleted alert rule "${existing.name}"`
  });
}

export async function testAlertRule(env, ruleId, user) {
  const rule = await getRuleById(env, ruleId);
  if (!rule) throw new HttpError(404, "NOT_FOUND", "Alert rule not found.");
  await requireMember(env, rule.project_id, user.id);

  const projectName = await getProjectNameById(env, rule.project_id);
  const { summaryText, body } = formatWebhookPayload(rule.channel_type, {
    projectName,
    rule,
    incident: {
      id: null,
      severity: rule.severity_min,
      title: "Sample test alert from CrashCard",
      snippet: "Error: connect ECONNREFUSED [IP_1]:5432 (redacted test payload)",
      count: rule.threshold_count
    },
    isTest: true,
    appBaseUrl: env.CORS_ORIGIN
  });

  const outcome = await sendWebhookWithRetry(rule.webhook_url, body, env);
  const delivery = await insertAlertDelivery(env, {
    ruleId: rule.id,
    projectId: rule.project_id,
    incidentId: null,
    status: outcome.ok ? "sent" : "failed",
    httpStatus: outcome.httpStatus,
    errorMessage: outcome.error,
    payloadSummary: summaryText,
    isTest: true
  });

  await recordAuditEvent(env, {
    projectId: rule.project_id,
    actorUserId: user.id,
    actorEmail: user.email,
    action: "alert_rule.tested",
    resourceType: "alert_rule",
    resourceId: rule.id,
    summary: `Tested alert rule "${rule.name}" -> ${outcome.ok ? "sent" : "failed"}`
  });

  return { ok: outcome.ok, httpStatus: outcome.httpStatus, error: outcome.error, delivery };
}

export async function evaluateProjectAlerts(env, projectId, incident) {
  try {
    const rules = await listEnabledRulesForProject(env, projectId);
    if (rules.length === 0) return;

    const eventRank = SEVERITY_RANK[incident.severity] ?? 2;
    const projectName = await getProjectNameById(env, projectId);

    for (const rule of rules) {
      if (eventRank < (SEVERITY_RANK[rule.severity_min] ?? 2)) continue;
      const count = await countAlertWindowEvents(env, projectId, severitiesMeetingMin(rule.severity_min), rule.window_minutes);
      if (count < rule.threshold_count) continue;

      const claimed = await claimAlertRuleTrigger(env, rule.id);
      if (!claimed) continue;

      const { summaryText, body } = formatWebhookPayload(claimed.channel_type, {
        projectName,
        rule: claimed,
        incident: { ...incident, count },
        isTest: false,
        appBaseUrl: env.CORS_ORIGIN
      });

      let outcome;
      try {
        outcome = await sendWebhookWithRetry(claimed.webhook_url, body, env);
      } catch (err) {
        outcome = { ok: false, httpStatus: null, error: err instanceof Error ? err.message.slice(0, 180) : "Blocked webhook" };
      }

      await insertAlertDelivery(env, {
        ruleId: claimed.id,
        projectId,
        incidentId: incident.id || null,
        status: outcome.ok ? "sent" : "failed",
        httpStatus: outcome.httpStatus,
        errorMessage: outcome.error,
        payloadSummary: summaryText,
        isTest: false
      });
    }
  } catch (err) {
    console.error("Alert evaluator failed:", err instanceof Error ? err.message : "Unknown error");
  }
}
