import { gunzipSync } from "node:zlib";
import { extractErrorGroups, scrub } from "@crashcard/core";
import { findIncidentMissingCause, updateIncidentCause } from "../db/ingestDb.js";
import { getUploadById, ingestUploadGroupTx, updateUploadRecord } from "../db/uploadsDb.js";
import { getSupabaseAdminClient } from "../lib/supabase.js";
import { resolveIncidentCause } from "../services/causeService.js";
import { evaluateProjectAlerts } from "../services/alertsService.js";
import { UPLOADS_BUCKET, uploadPartObjectPath } from "../services/uploadsService.js";

const MAX_DECOMPRESSED_BYTES = 10 * 1024 * 1024;

function decodePartBuffer(buffer) {
  if (buffer.length >= 2 && buffer[0] === 0x1f && buffer[1] === 0x8b) {
    return gunzipSync(buffer, { maxOutputLength: MAX_DECOMPRESSED_BYTES }).toString("utf8");
  }
  return buffer.toString("utf8");
}

async function processUploadPart(env, upload, partIndex, checkedMissingCause) {
  const supabase = getSupabaseAdminClient(env);
  const objectPath = uploadPartObjectPath(upload.project_id, upload.id, partIndex);

  try {
    const { data, error } = await supabase.storage.from(UPLOADS_BUCKET).download(objectPath);
    if (error || !data) {
      throw new Error(`Could not download upload part ${partIndex + 1}.`);
    }

    const compressedBuf = Buffer.from(await data.arrayBuffer());
    const rawText = decodePartBuffer(compressedBuf);
    const scrubbedPart = scrub(rawText).text;
    const groups = await extractErrorGroups(scrubbedPart);

    for (let idx = 0; idx < groups.length; idx += 1) {
      const group = groups[idx];
      const occurredAt = group.firstTimestamp || new Date().toISOString();
      const tx = await ingestUploadGroupTx(env, {
        projectId: upload.project_id,
        eventId: `upload:${upload.id}:p${partIndex}:g${idx}`,
        fingerprint: group.exactKey,
        title: group.headline.slice(0, 160),
        severity: group.severity || "ERROR",
        message: group.headline,
        stack: group.contextText,
        occurredAt,
        count: group.count,
        cause: null
      });

      let targetIncidentId = tx.isNew ? tx.incidentId : null;
      if (!targetIncidentId && !checkedMissingCause.has(group.exactKey)) {
        checkedMissingCause.add(group.exactKey);
        targetIncidentId = await findIncidentMissingCause(env, upload.project_id, group.exactKey);
      }
      if (targetIncidentId) {
        const cause = await resolveIncidentCause(
          env,
          { severity: group.severity, message: group.headline, stack: group.contextText },
          { exactKey: group.exactKey, classKey: group.classKey }
        );
        await updateIncidentCause(env, targetIncidentId, upload.project_id, cause);
      }
      if (!tx.deduplicated && tx.incidentId) {
        await evaluateProjectAlerts(env, upload.project_id, {
          id: tx.incidentId,
          title: group.headline.slice(0, 160),
          severity: group.severity || "ERROR",
          snippet: group.contextText || group.headline
        });
      }
    }
  } finally {
    await supabase.storage.from(UPLOADS_BUCKET).remove([objectPath]).catch(() => {});
  }
}

export async function processUploadJob(env, job) {
  const { uploadId } = job.data || {};
  if (!uploadId) {
    throw new Error("Malformed upload job payload.");
  }

  const upload = await getUploadById(env, uploadId);
  if (!upload || upload.status === "completed") {
    return;
  }

  await updateUploadRecord(env, uploadId, { status: "processing", error: null });
  const checkedMissingCause = new Set();

  try {
    for (let partIndex = upload.done_parts; partIndex < upload.total_parts; partIndex += 1) {
      await processUploadPart(env, upload, partIndex, checkedMissingCause);
      await updateUploadRecord(env, uploadId, { done_parts: partIndex + 1 });
    }
    await updateUploadRecord(env, uploadId, {
      status: "completed",
      done_parts: upload.total_parts,
      error: null
    });
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 240) : "Upload processing failed.";
    await updateUploadRecord(env, uploadId, { status: "failed", error: message });
    throw err;
  }
}
