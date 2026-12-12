import { createHash, randomBytes } from "node:crypto";
import {
  createProjectWithOwner,
  getMembership,
  insertIngestKey,
  listKeysForProject,
  listProjectsForUser,
  revokeKeyInProject
} from "../db/projectsDb.js";
import { HttpError } from "../middleware/errorHandler.js";

export function hashIngestKey(rawKey) {
  return createHash("sha256").update(rawKey).digest("hex");
}

function generateRawIngestKey() {
  const randomPart = randomBytes(24).toString("base64url");
  return `cc_live_${randomPart}`;
}

async function requireMember(env, projectId, userId) {
  const membership = await getMembership(env, projectId, userId);
  if (!membership) {
    throw new HttpError(404, "PROJECT_NOT_FOUND", "Project not found.");
  }
  return membership;
}

async function requireOwner(env, projectId, userId) {
  const membership = await requireMember(env, projectId, userId);
  if (membership.role !== "owner") {
    throw new HttpError(403, "FORBIDDEN", "Only project owners can manage ingest keys.");
  }
  return membership;
}

export async function getUserProjects(env, userId) {
  return listProjectsForUser(env, userId);
}

export async function createUserProject(env, name, userId) {
  const cleanName = name.trim();
  const existing = await listProjectsForUser(env, userId);
  if (existing.some((proj) => proj.name.trim().toLowerCase() === cleanName.toLowerCase())) {
    throw new HttpError(
      409,
      "DUPLICATE_PROJECT",
      `You already have a project named "${cleanName}". Choose a distinct name.`
    );
  }
  return createProjectWithOwner(env, cleanName, userId);
}

export async function getProjectKeys(env, projectId, userId) {
  await requireMember(env, projectId, userId);
  return listKeysForProject(env, projectId);
}

export async function createProjectKey(env, projectId, userId, label) {
  await requireOwner(env, projectId, userId);
  const rawKey = generateRawIngestKey();
  const keyHash = hashIngestKey(rawKey);
  const keyPrefix = rawKey.slice(0, 14);

  const keyMeta = await insertIngestKey(env, {
    projectId,
    label,
    keyPrefix,
    keyHash,
    userId
  });

  // Return the plaintext key once; only its SHA-256 hash is stored.
  return { key: keyMeta, rawKey };
}

export async function revokeProjectKey(env, projectId, userId, keyId) {
  await requireOwner(env, projectId, userId);
  const revoked = await revokeKeyInProject(env, projectId, keyId);
  if (!revoked) {
    throw new HttpError(404, "KEY_NOT_FOUND", "Active ingest key not found.");
  }
  return revoked;
}
