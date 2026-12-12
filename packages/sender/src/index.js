import { randomUUID } from "node:crypto";
import { scrub } from "@crashcard/core";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function parseRetryAfterMs(headerValue) {
  if (!headerValue) return 1000;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds > 0) return Math.min(120_000, Math.ceil(seconds * 1000));
  const dateMs = Date.parse(headerValue);
  if (Number.isFinite(dateMs)) return Math.min(120_000, Math.max(500, dateMs - Date.now()));
  return 1000;
}

function normalizeError(err) {
  if (err instanceof Error) return { message: err.message || err.name || "Error", stack: err.stack || "" };
  const text = typeof err === "string" ? err : JSON.stringify(err || "Unknown error");
  return { message: text, stack: "" };
}

function buildSafeEvent(err, context = {}) {
  const { message, stack } = normalizeError(err);
  return {
    eventId: typeof context.eventId === "string" && context.eventId ? context.eventId : randomUUID(),
    message: scrub(message.slice(0, 1000)).text || "Unknown error",
    stack: stack ? scrub(stack.slice(0, 8000)).text : undefined,
    requestId: typeof context.requestId === "string" ? scrub(context.requestId.slice(0, 120)).text : undefined,
    release: typeof context.release === "string" ? scrub(context.release.slice(0, 120)).text : undefined,
    severity: context.severity || "ERROR",
    occurredAt: context.occurredAt || new Date().toISOString()
  };
}

export function createSender(options = {}) {
  const key = typeof options.key === "string" ? options.key.trim() : "";
  const baseUrl = typeof options.url === "string" ? options.url.trim().replace(/\/+$/, "") : "";
  const batchSize = Math.min(100, Math.max(1, options.batchSize || 50));
  const maxQueue = Math.max(100, options.maxQueue || 5000);
  const flushIntervalMs = Math.max(100, options.flushIntervalMs || 1000);
  const maxRetries = Math.max(0, options.maxRetries ?? 3);
  const retryBaseMs = Math.max(50, options.retryBaseMs || 250);
  const defaultRelease = typeof options.release === "string" ? options.release.trim() : undefined;

  const queue = [];
  let timer = null;
  let activeFlush = null;
  let rateLimitedUntil = 0;
  const stats = { sent: 0, dropped: 0, failed: 0 };

  async function postBatch(batch) {
    if (!key || !baseUrl) {
      stats.failed += batch.length;
      return { status: "failed" };
    }

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      let waitMs = retryBaseMs * 2 ** attempt;
      try {
        const res = await fetch(`${baseUrl}/api/ingest/events`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Ingest-Key": key },
          body: JSON.stringify({ events: batch })
        });
        if (res.ok) {
          stats.sent += batch.length;
          return { status: "sent" };
        }
        if (res.status === 429) {
          const retryAfterMs = parseRetryAfterMs(res.headers.get("retry-after"));
          if (attempt >= maxRetries) return { status: "rate_limited", retryAfterMs };
          waitMs = retryAfterMs;
        } else if (res.status >= 400 && res.status < 500) {
          stats.failed += batch.length;
          return { status: "failed" };
        }
      } catch {
        // Retry transient network errors while preserving eventIds.
      }
      if (attempt < maxRetries) await sleep(waitMs);
    }
    stats.failed += batch.length;
    return { status: "failed" };
  }

  async function drainQueue() {
    while (queue.length > 0) {
      const waitRemaining = rateLimitedUntil - Date.now();
      if (waitRemaining > 0) await sleep(waitRemaining);
      const batch = queue.splice(0, batchSize);
      const outcome = await postBatch(batch);
      if (outcome.status === "rate_limited") {
        // Keep events queued without counting them as failed; wait for Retry-After.
        queue.unshift(...batch);
        rateLimitedUntil = Date.now() + outcome.retryAfterMs;
        break;
      }
    }
  }

  async function flush() {
    if (activeFlush) return activeFlush;
    activeFlush = drainQueue().finally(() => { activeFlush = null; });
    await activeFlush;
    return { ...stats, buffered: queue.length };
  }

  function ensureTimer() {
    if (timer) return;
    timer = setInterval(() => {
      if (queue.length > 0 && Date.now() >= rateLimitedUntil) void flush();
    }, flushIntervalMs);
    if (typeof timer.unref === "function") timer.unref();
  }

  function captureError(err, context = {}) {
    try {
      if (queue.length >= maxQueue) { queue.shift(); stats.dropped += 1; }
      queue.push(buildSafeEvent(err, { release: defaultRelease, ...context }));
      ensureTimer();
      if (queue.length >= batchSize && Date.now() >= rateLimitedUntil) setImmediate(() => void flush());
    } catch {
      // Never crash or slow down the host app.
    }
  }

  function expressErrorHandler(err, req, _res, next) {
    const reqId = req?.id || req?.headers?.["x-request-id"];
    captureError(err, { requestId: typeof reqId === "string" ? reqId : undefined });
    if (typeof next === "function") next(err);
  }

  async function stop() {
    if (timer) { clearInterval(timer); timer = null; }
    return flush();
  }

  return { captureError, expressErrorHandler, flush, stop };
}
