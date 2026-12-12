import { loadOverviewEvents, loadOverviewIncidents } from "../db/overviewDb.js";
import { getMembership, listProjectsForUser } from "../db/projectsDb.js";
import { HttpError } from "../middleware/errorHandler.js";

const RANGE_HOURS = { "24h": 24, "7d": 24 * 7, "30d": 24 * 30 };

function buildBuckets(range, nowMs) {
  const buckets = new Map();
  if (range === "24h") {
    for (let i = 23; i >= 0; i -= 1) {
      const d = new Date(nowMs - i * 3600_000);
      const key = `${d.toISOString().slice(0, 13)}:00`;
      buckets.set(key, { bucket: `${d.toISOString().slice(11, 13)}:00`, fatal: 0, error: 0, warn: 0 });
    }
    return buckets;
  }
  const days = range === "30d" ? 30 : 7;
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(nowMs - i * 86400_000);
    const key = d.toISOString().slice(0, 10);
    buckets.set(key, { bucket: key.slice(5), fatal: 0, error: 0, warn: 0 });
  }
  return buckets;
}

export async function getOverviewAnalytics(env, userId, { projectId, range }) {
  let projectIds = [];
  if (projectId) {
    const member = await getMembership(env, projectId, userId);
    if (!member) throw new HttpError(404, "NOT_FOUND", "Project not found.");
    projectIds = [projectId];
  } else {
    const projects = await listProjectsForUser(env, userId);
    projectIds = projects.map((p) => p.id);
  }

  const nowMs = Date.now();
  const sinceIso = new Date(nowMs - RANGE_HOURS[range] * 3600_000).toISOString();
  const [incidents, events] = await Promise.all([
    loadOverviewIncidents(env, projectIds, sinceIso),
    loadOverviewEvents(env, projectIds, sinceIso)
  ]);

  let totalEvents = 0;
  let openIncidents = 0;
  let criticalIncidents = 0;
  let resolvedIncidents = 0;
  const severityBreakdown = { fatal: 0, error: 0, warn: 0, info: 0 };

  for (const inc of incidents) {
    const count = Number(inc.count || 0);
    totalEvents += count;
    if (inc.status === "open" || inc.status === "investigating") {
      openIncidents += 1;
      if (inc.severity === "FATAL" || inc.severity === "ERROR") criticalIncidents += 1;
    } else if (inc.status === "resolved") {
      resolvedIncidents += 1;
    }
    const sevKey = String(inc.severity || "ERROR").toLowerCase();
    if (sevKey in severityBreakdown) severityBreakdown[sevKey] += count;
  }

  const totalActionable = openIncidents + resolvedIncidents;
  const resolutionRatePct = totalActionable > 0 ? Math.round((resolvedIncidents / totalActionable) * 100) : 0;

  const bucketMap = buildBuckets(range, nowMs);
  for (const ev of events) {
    const iso = new Date(ev.occurredAt).toISOString();
    const key = range === "24h" ? `${iso.slice(0, 13)}:00` : iso.slice(0, 10);
    const slot = bucketMap.get(key);
    if (!slot) continue;
    if (ev.severity === "FATAL") slot.fatal += 1;
    else if (ev.severity === "WARN") slot.warn += 1;
    else if (ev.severity !== "INFO") slot.error += 1;
  }

  const topPatterns = [...incidents]
    .sort((a, b) => Number(b.count) - Number(a.count))
    .slice(0, 5)
    .map((inc) => ({
      incidentId: inc.id,
      title: inc.title,
      severity: inc.severity,
      count: Number(inc.count || 0),
      lastSeenAt: inc.last_seen
    }));

  const recentCritical = incidents
    .filter((inc) => (inc.status === "open" || inc.status === "investigating") && (inc.severity === "FATAL" || inc.severity === "ERROR"))
    .slice(0, 5)
    .map((inc) => ({
      id: inc.id,
      projectId: inc.project_id,
      title: inc.title,
      severity: inc.severity,
      status: inc.status,
      count: Number(inc.count || 0),
      firstSeen: inc.first_seen,
      lastSeen: inc.last_seen
    }));

  return {
    range,
    kpis: { totalEvents, openIncidents, criticalIncidents, resolvedIncidents, resolutionRatePct },
    timeline: Array.from(bucketMap.values()),
    severityBreakdown,
    topPatterns,
    recentCritical
  };
}
