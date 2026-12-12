import { scrub } from "@crashcard/core";
import { insertAuditLog, queryAuditLogs } from "../db/auditDb.js";
import { getMembership, listProjectsForUser } from "../db/projectsDb.js";
import { HttpError } from "../middleware/errorHandler.js";
import { scrubStringsRecursively } from "./scrubPayload.js";

export async function recordAuditEvent(env, event) {
  try {
    if (!event?.actorUserId) return;
    const safeSummary = scrub(String(event.summary || event.action || "Action")).text.slice(0, 300);
    const safeMetadata = event.metadata ? scrubStringsRecursively(event.metadata).scrubbed : {};
    await insertAuditLog(env, {
      projectId: event.projectId || null,
      actorUserId: event.actorUserId,
      actorEmail: String(event.actorEmail || "user"),
      action: String(event.action),
      resourceType: String(event.resourceType || "resource"),
      resourceId: event.resourceId ? String(event.resourceId) : null,
      summary: safeSummary,
      metadata: safeMetadata
    });
  } catch (err) {
    console.error("Audit log skipped:", err instanceof Error ? err.message : "Unknown error");
  }
}

export async function listAuditLogs(env, userId, filters) {
  let allowedProjectIds = [];
  if (filters.projectId) {
    const member = await getMembership(env, filters.projectId, userId);
    if (!member) throw new HttpError(404, "NOT_FOUND", "Project not found.");
    allowedProjectIds = [filters.projectId];
  } else {
    const projects = await listProjectsForUser(env, userId);
    allowedProjectIds = projects.map((p) => p.id);
  }

  return queryAuditLogs(env, {
    userId,
    allowedProjectIds,
    projectId: filters.projectId || null,
    action: filters.action || null,
    q: filters.q || "",
    days: filters.days,
    limit: filters.limit
  });
}

function escapeCsvCell(value) {
  const raw = String(value ?? "");
  const formulaSafe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export function formatAuditCsv(entries) {
  const header = ["Timestamp", "Actor", "Action", "Resource Type", "Resource ID", "Summary"].join(",");
  const rows = entries.map((entry) =>
    [
      escapeCsvCell(entry.createdAt),
      escapeCsvCell(entry.actorEmail),
      escapeCsvCell(entry.action),
      escapeCsvCell(entry.resourceType),
      escapeCsvCell(entry.resourceId || ""),
      escapeCsvCell(entry.summary)
    ].join(",")
  );
  return [header, ...rows].join("\n");
}
