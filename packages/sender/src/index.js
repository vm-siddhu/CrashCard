import { randomUUID } from "node:crypto";
import { scrub } from "@crashcard/core";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeError(err) {
  if (err instanceof Error) {
    return {
      message: err.message || err.name || "Error",
      stack: err.stack || ""
    };
  }
  const text = typeof err === "string" ? err : JSON.stringify(err || "Unknown error");
  return { message: text, stack: "" };
}

function buildSafeEvent(err, context = {}) {
  const { message, stack } = normalizeError(err);
  const safeMessage = scrub(message.slice(0, 1000)).text;
  const safeStack = stack ? scrub(stack.slice(0, 8000)).text : undefined;
  const safeReqId =
    typeof context.requestId === "string" ? scrub(context.requestId.slice(0, 120)).text : undefined;
  const safeRelease =
    typeof context.release === "string" ? scrub(context.release.slice(0, 120)).text : undefined;

  return {
    eventId: typeof context.eventId === "string" && context.eventId ? context.eventId : randomUUID(),
    message: safeMessage || "Unknown error",
    stack: safeStack,
    requestId: safeReqId,
    release: safeRelease,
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
  let stats = { sent: 0, dropped: 0, failed: 0 };

  async function postBatch(batch) {
    if (!key || !baseUrl) {
      stats.failed += batch.length;
      return false;
    }

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const res = await fetch(`${baseUrl}/api/ingest/events`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Ingest-Key": key },
          body: JSON.stringify({ events: batch })
        });
        if (res.ok) {
          stats.sent += batch.length;
          return true;
        }
        if (res.status >= 400 && res.status < 500 && res.status !== 429) {
          stats.failed += batch.length;
          return false;
        }
      } catch {
        // Retry transient network failures with growing delay keeping the same eventIds.
      }
      if (attempt < maxRetries) {
        await sleep(retryBaseMs * 2 ** attempt);
      }
    }
    stats.failed += batch.length;
    return false;
  }

  async function drainQueue() {
    while (queue.length > 0) {
      const batch = queue.splice(0, batchSize);
      await postBatch(batch);
    }
  }

  async function flush() {
    if (activeFlush) return activeFlush;
    activeFlush = drainQueue().finally(() => {
      activeFlush = null;
    });
    await activeFlush;
    return { ...stats, buffered: queue.length };
  }

  function ensureTimer() {
    if (timer) return;
    timer = setInterval(() => {
      if (queue.length > 0) void flush();
    }, flushIntervalMs);
    if (typeof timer.unref === "function") timer.unref();
  }

  function captureError(err, context = {}) {
    try {
      if (queue.length >= maxQueue) {
        queue.shift();
        stats.dropped += 1;
      }
      queue.push(buildSafeEvent(err, { release: defaultRelease, ...context }));
      ensureTimer();
      if (queue.length >= batchSize) {
        setImmediate(() => void flush());
      }
    } catch {
      // Never throw or slow down the host app.
    }
  }

  function expressErrorHandler(err, req, _res, next) {
    const reqId = req?.id || req?.headers?.["x-request-id"];
    captureError(err, { requestId: typeof reqId === "string" ? reqId : undefined });
    if (typeof next === "function") next(err);
  }

  async function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    return flush();
  }

  return { captureError, expressErrorHandler, flush, stop };
}
