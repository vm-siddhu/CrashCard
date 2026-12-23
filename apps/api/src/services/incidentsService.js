import {
  getIncidentById,
  listEventsForIncident,
  listFixesForIncident,
  listIncidentsForProject,
  updateIncidentStatus
} from "../db/incidentsDb.js";
import { listFailedJobsForProject, takeFailedJobForRetry } from "../db/ingestDb.js";
import { getMembership } from "../db/projectsDb.js";
import {
  getIncidentRelease,
  listEventsByRequestIds,
  listSurroundingEvents
} from "../db/releasesDb.js";
import { HttpError } from "../middleware/errorHandler.js";
import { sendIngestBatch } from "../queue/boss.js";
import { recordAuditEvent } from "./auditService.js";
import { buildIncidentEvidence } from "./evidenceService.js";

async function requireMember(env, projectId, userId) {
  const membership = await getMembership(env, projectId, userId);
  if (!membership) {
    throw new HttpError(404, "NOT_FOUND", "Project or incident not found.");
  }
  return membership;
}

async function requireOwner(env, projectId, userId) {
  const membership = await requireMember(env, projectId, userId);
  if (membership.role !== "owner") {
    throw new HttpError(403, "FORBIDDEN", "Only project owners can view or retry failed jobs.");
  }
  return membership;
}

export async function getProjectIncidents(env, projectId, userId, filters) {
  await requireMember(env, projectId, userId);
  return listIncidentsForProject(env, projectId, filters);
}

export async function getIncidentDetail(env, incidentId, userId) {
  const incident = await getIncidentById(env, incidentId);
  if (!incident) {
    throw new HttpError(404, "NOT_FOUND", "Incident not found.");
  }
  await requireMember(env, incident.projectId, userId);

  const [events, fixes] = await Promise.all([
    listEventsForIncident(env, incident.id, incident.projectId),
    listFixesForIncident(env, incident.id, incident.projectId)
  ]);

  const linkedReleaseId = events.find((ev) => ev.releaseId)?.releaseId || null;
  const firstMs = new Date(incident.firstSeen).getTime();
  const fromIso = new Date(firstMs - 5 * 60_000).toISOString();
  const toIso = new Date(firstMs + 60_000).toISOString();
  const requestIds = [...new Set(events.map((ev) => ev.requestId).filter(Boolean))];

  const [release, surroundingEvents, requestEvents] = await Promise.all([
    getIncidentRelease(env, incident.projectId, linkedReleaseId, incident.firstSeen),
    listSurroundingEvents(env, incident.projectId, fromIso, toIso),
    listEventsByRequestIds(env, incident.projectId, requestIds)
  ]);

  const evidence = buildIncidentEvidence({
    incident,
    events,
    release,
    surroundingEvents,
    requestEvents
  });

  return { incident, events, release, evidence, relatedEvents: requestEvents, fixes };
}

export async function changeIncidentStatus(env, incidentId, userId, status, actorEmail = "user") {
  const existing = await getIncidentById(env, incidentId);
  if (!existing) {
    throw new HttpError(404, "NOT_FOUND", "Incident not found.");
  }
  await requireMember(env, existing.projectId, userId);
  const updated = await updateIncidentStatus(env, incidentId, existing.projectId, status);
  if (!updated) {
    throw new HttpError(404, "NOT_FOUND", "Incident not found.");
  }
  await recordAuditEvent(env, {
    projectId: existing.projectId,
    actorUserId: userId,
    actorEmail,
    action: "incident.status_changed",
    resourceType: "incident",
    resourceId: incidentId,
    summary: `Changed status from ${existing.status} to ${status} on "${existing.title.slice(0, 80)}"`,
    metadata: { from: existing.status, to: status }
  });
  return updated;
}

export async function getProjectFailedJobs(env, projectId, userId) {
  await requireOwner(env, projectId, userId);
  return listFailedJobsForProject(env, projectId);
}

export async function retryProjectFailedJob(env, projectId, userId, jobId) {
  await requireOwner(env, projectId, userId);
  const job = await takeFailedJobForRetry(env, projectId, jobId);
  if (!job) {
    throw new HttpError(404, "JOB_NOT_FOUND", "Failed job not found or already retried.");
  }
  const bossJobId = await sendIngestBatch(env, job.payload);
  return { id: job.id, queuedJobId: bossJobId };
}
