import { computeTriggerFingerprint, matchKnownError, scrub } from "@crashcard/core";
import { ingestErrorEventTx, insertFailedJob, updateIncidentCause } from "../db/ingestDb.js";
import { findReleaseForEvent } from "../db/releasesDb.js";
import { consumeAiBudget } from "../services/aiBudget.js";
import { filterDangerousDiagnosisCommands } from "../services/commandFilter.js";
import { buildFallbackDiagnosis, generateAiDiagnosis } from "../services/llm.js";
import { hasUsableGeminiKey } from "../config/env.js";

function buildRuleShortlist(event, fingerprint) {
  const sample = event.stack ? `${event.message}\n${event.stack}` : event.message;
  const known = matchKnownError(sample);
  const lines = sample.split(/\r?\n/).slice(0, 12).map((text, idx) => ({ lineNumber: idx + 1, text }));
  return {
    candidates: [
      {
        id: "trig-1",
        score: 100,
        pattern: {
          signature: fingerprint.exactKey,
          classKey: fingerprint.classKey || known?.classKey || null,
          severity: event.severity || "ERROR",
          count: 1,
          firstLine: 1,
          lastLine: lines.length,
          sample: event.message.slice(0, 240)
        },
        knownErrorId: known?.id,
        contextLines: lines
      }
    ],
    topPatterns: [],
    ruleConfidence: known ? "high" : "medium"
  };
}

async function resolveNewIncidentCause(env, event, fingerprint) {
  const shortlist = buildRuleShortlist(event, fingerprint);
  if (hasUsableGeminiKey(env)) {
    const budget = await consumeAiBudget(env, "worker");
    if (budget.allowed) {
      try {
        const ai = await generateAiDiagnosis(env, shortlist);
        return filterDangerousDiagnosisCommands(ai);
      } catch {
        // Fall through cleanly to deterministic offline rules when AI fails.
      }
    }
  }
  return filterDangerousDiagnosisCommands(buildFallbackDiagnosis(shortlist));
}

async function processSingleEvent(env, projectId, rawEvent, releaseCache, fpCache) {
  const message = scrub(String(rawEvent.message || "Unknown error").slice(0, 1000)).text;
  const stack = rawEvent.stack ? scrub(String(rawEvent.stack).slice(0, 8000)).text : null;
  const requestId = rawEvent.requestId ? scrub(String(rawEvent.requestId).slice(0, 120)).text : null;
  const occurredAt = rawEvent.occurredAt || new Date().toISOString();

  const relKey = rawEvent.release || "__latest__";
  if (!releaseCache.has(relKey)) {
    releaseCache.set(relKey, await findReleaseForEvent(env, projectId, rawEvent.release || null, occurredAt));
  }
  const releaseId = releaseCache.get(relKey);

  const firstLine = message.split(/\r?\n/)[0] || message;
  const known = matchKnownError(stack ? `${message}\n${stack}` : message);
  const fpKey = `${firstLine}\u0000${rawEvent.severity || "ERROR"}\u0000${known?.classKey || ""}`;
  if (!fpCache.has(fpKey)) {
    fpCache.set(
      fpKey,
      await computeTriggerFingerprint({
        signature: firstLine,
        classKey: known?.classKey || null,
        severity: rawEvent.severity || "ERROR",
        count: 1,
        firstLine: 1,
        lastLine: 1,
        sample: firstLine
      })
    );
  }
  const fingerprint = fpCache.get(fpKey);

  const tx = await ingestErrorEventTx(env, {
    projectId,
    eventId: String(rawEvent.eventId),
    fingerprint: fingerprint.exactKey,
    title: firstLine.slice(0, 160),
    severity: rawEvent.severity || "ERROR",
    message,
    stack,
    requestId,
    occurredAt,
    releaseId,
    cause: null
  });

  // Generate cause once when the incident is first created; works with AI off too.
  if (tx.isNew && tx.incidentId) {
    const cause = await resolveNewIncidentCause(env, { ...rawEvent, message, stack }, fingerprint);
    await updateIncidentCause(env, tx.incidentId, projectId, cause);
  }
}

export async function processIngestJob(env, job) {
  const { projectId, events } = job.data || {};
  if (!projectId || !Array.isArray(events)) {
    throw new Error("Malformed ingest job payload.");
  }

  const releaseCache = new Map();
  const fpCache = new Map();
  const chunkSize = 15;
  for (let i = 0; i < events.length; i += chunkSize) {
    const chunk = events.slice(i, i + chunkSize);
    await Promise.all(
      chunk.map((rawEvent) => processSingleEvent(env, projectId, rawEvent, releaseCache, fpCache))
    );
  }
}

export async function recordDeadLetterJob(env, job) {
  const data = job.data || {};
  if (!data.projectId) return;
  await insertFailedJob(env, {
    projectId: data.projectId,
    bossJobId: job.id,
    payload: data,
    errorMessage: "Ingest job exceeded 3 retries."
  });
}
