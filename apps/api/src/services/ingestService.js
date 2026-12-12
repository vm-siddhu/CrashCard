import { scrub } from "@crashcard/core";
import { checkAndIncrementRateWindow } from "../db/ingestDb.js";
import { HttpError } from "../middleware/errorHandler.js";
import { sendIngestBatch } from "../queue/boss.js";

function scrubEventInput(event) {
  const message = scrub(event.message.slice(0, 1000)).text;
  const stack = event.stack ? scrub(event.stack.slice(0, 8000)).text : undefined;
  const requestId = event.requestId ? scrub(event.requestId.slice(0, 120)).text : undefined;
  const release = event.release ? scrub(event.release.slice(0, 120)).text : undefined;

  return {
    eventId: event.eventId,
    message: message || "Unknown error",
    stack,
    requestId,
    release,
    severity: event.severity || "ERROR",
    occurredAt: event.occurredAt || new Date().toISOString()
  };
}

export async function enqueueIngestEvents(env, projectId, events) {
  const rateCheck = await checkAndIncrementRateWindow(
    env,
    projectId,
    events.length,
    env.INGEST_EVENTS_PER_MINUTE
  );

  if (!rateCheck.allowed) {
    const err = new HttpError(
      429,
      "PROJECT_RATE_LIMITED",
      "Project ingest rate limit exceeded. Retry after the backoff window."
    );
    err.retryAfterSeconds = rateCheck.retryAfterSeconds;
    throw err;
  }

  // Re-scrub on intake so no raw secret ever enters the Postgres queue.
  const safeEvents = events.map(scrubEventInput);
  const jobId = await sendIngestBatch(env, { projectId, events: safeEvents });
  return { queued: safeEvents.length, jobId };
}
