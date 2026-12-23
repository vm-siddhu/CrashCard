import { getMembership } from "../db/projectsDb.js";
import {
  createUploadRecord,
  getUploadById,
  listStaleUnfinishedUploads,
  runDatabaseRetentionCleanup,
  updateUploadRecord
} from "../db/uploadsDb.js";
import { getSupabaseAdminClient } from "../lib/supabase.js";
import { HttpError } from "../middleware/errorHandler.js";
import { sendUploadJob } from "../queue/boss.js";

export const UPLOADS_BUCKET = "crash-uploads";

export function uploadPartObjectPath(projectId, uploadId, partIndex) {
  return `${projectId}/${uploadId}/part-${String(partIndex).padStart(4, "0")}.gz`;
}

function formatUploadDto(row) {
  return {
    id: row.id,
    projectId: row.project_id,
    status: row.status,
    totalParts: row.total_parts,
    doneParts: row.done_parts,
    fileSizeBytes: Number(row.file_size_bytes || 0),
    error: row.error || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function requireMember(env, projectId, userId) {
  const membership = await getMembership(env, projectId, userId);
  if (!membership) {
    throw new HttpError(404, "NOT_FOUND", "Project or upload not found.");
  }
  return membership;
}

export async function ensureUploadsBucket(env) {
  const supabase = getSupabaseAdminClient(env);
  const { error } = await supabase.storage.getBucket(UPLOADS_BUCKET);
  if (!error) return;

  const { error: createErr } = await supabase.storage.createBucket(UPLOADS_BUCKET, {
    public: false,
    fileSizeLimit: 10 * 1024 * 1024
  });
  if (createErr && !String(createErr.message || "").toLowerCase().includes("already exists")) {
    throw new HttpError(500, "STORAGE_ERROR", "Could not initialize private upload bucket.");
  }
}

export async function startUpload(env, projectId, userId, { totalParts, fileSizeBytes }) {
  await requireMember(env, projectId, userId);
  const maxBytes = env.MAX_UPLOAD_MB * 1024 * 1024;
  if (fileSizeBytes > maxBytes) {
    throw new HttpError(
      413,
      "PAYLOAD_TOO_LARGE",
      `File exceeds MAX_UPLOAD_MB limit (${env.MAX_UPLOAD_MB} MB).`
    );
  }

  await ensureUploadsBucket(env);
  const upload = await createUploadRecord(env, { projectId, userId, totalParts, fileSizeBytes });
  const supabase = getSupabaseAdminClient(env);

  const parts = [];
  for (let i = 0; i < totalParts; i += 20) {
    const batchIndexes = Array.from(
      { length: Math.min(20, totalParts - i) },
      (_, offset) => i + offset
    );
    const created = await Promise.all(
      batchIndexes.map(async (partIndex) => {
        const path = uploadPartObjectPath(projectId, upload.id, partIndex);
        const { data, error } = await supabase.storage.from(UPLOADS_BUCKET).createSignedUploadUrl(path);
        if (error || !data?.signedUrl) {
          throw new HttpError(500, "STORAGE_ERROR", "Could not issue signed upload URL.");
        }
        return { partIndex, path, signedUrl: data.signedUrl, token: data.token };
      })
    );
    parts.push(...created);
  }

  return {
    uploadId: upload.id,
    maxUploadMb: env.MAX_UPLOAD_MB,
    bucket: UPLOADS_BUCKET,
    parts
  };
}

export async function completeUpload(env, uploadId, userId) {
  const upload = await getUploadById(env, uploadId);
  if (!upload) throw new HttpError(404, "NOT_FOUND", "Upload not found.");
  await requireMember(env, upload.project_id, userId);

  if (upload.status !== "uploading") {
    return formatUploadDto(upload);
  }

  await updateUploadRecord(env, uploadId, { status: "queued", error: null });
  await sendUploadJob(env, { uploadId: upload.id, projectId: upload.project_id });
  const updated = await getUploadById(env, uploadId);
  return formatUploadDto(updated || { ...upload, status: "queued" });
}

export async function getUploadStatus(env, uploadId, userId) {
  const upload = await getUploadById(env, uploadId);
  if (!upload) throw new HttpError(404, "NOT_FOUND", "Upload not found.");
  await requireMember(env, upload.project_id, userId);
  return formatUploadDto(upload);
}

export async function cleanupStaleUploadsAndEvents(env) {
  const stale = await listStaleUnfinishedUploads(env);
  if (stale.length > 0) {
    const supabase = getSupabaseAdminClient(env);
    for (const row of stale) {
      const paths = Array.from({ length: row.total_parts }, (_, idx) =>
        uploadPartObjectPath(row.project_id, row.id, idx)
      );
      await supabase.storage.from(UPLOADS_BUCKET).remove(paths).catch(() => {});
    }
  }
  await runDatabaseRetentionCleanup(env);
}
