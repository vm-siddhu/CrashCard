import { scrub } from "@crashcard/core";
import { getIncidentById, insertIncidentFix } from "../db/incidentsDb.js";
import { getMembership } from "../db/projectsDb.js";
import { insertRelease } from "../db/releasesDb.js";
import { HttpError } from "../middleware/errorHandler.js";

export async function recordProjectRelease(env, projectId, input) {
  const version = scrub(input.version.slice(0, 120)).text;
  const commitSha = input.commitSha ? scrub(input.commitSha.slice(0, 80)).text : null;
  const changedFiles = (input.changedFiles || [])
    .slice(0, 200)
    .map((file) => scrub(String(file).slice(0, 300)).text);

  return insertRelease(env, {
    projectId,
    version,
    commitSha,
    changedFiles,
    deployedAt: input.deployedAt || new Date().toISOString()
  });
}

export async function addIncidentFix(env, incidentId, user, rawNote) {
  const incident = await getIncidentById(env, incidentId);
  if (!incident) {
    throw new HttpError(404, "NOT_FOUND", "Incident not found.");
  }

  const membership = await getMembership(env, incident.projectId, user.id);
  if (!membership) {
    throw new HttpError(404, "NOT_FOUND", "Incident not found.");
  }

  const note = scrub(rawNote.replace(/[\r\n\t]+/g, " ").trim().slice(0, 500)).text;
  const saved = await insertIncidentFix(env, {
    incidentId: incident.id,
    projectId: incident.projectId,
    note,
    authorId: user.id,
    authorEmail: user.email
  });
  return { ...saved, projectId: incident.projectId };
}
