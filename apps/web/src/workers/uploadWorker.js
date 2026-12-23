import { scrub } from "@crashcard/core";

const TARGET_PART_BYTES = 512 * 1024;
const MAX_SAFETY_PART_BYTES = 4 * 1024 * 1024;
const PEM_BEGIN_RE = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/;
const PEM_END_RE = /-----END [A-Z0-9 ]*PRIVATE KEY-----/;

function updatePrivateKeyState(lineText, inPrivateKey) {
  if (PEM_BEGIN_RE.test(lineText)) return true;
  if (PEM_END_RE.test(lineText)) return false;
  return inPrivateKey;
}

async function scanFileRanges(file) {
  const reader = file.stream().getReader();
  const decoder = new TextDecoder("utf-8");
  const ranges = [];
  let partStart = 0;
  let byteOffset = 0;
  let lineBytes = [];
  let inPrivateKey = false;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    for (let i = 0; i < value.length; i += 1) {
      const byte = value[i];
      if (lineBytes.length < 4096) lineBytes.push(byte);
      if (byte === 0x0a) {
        const lineText = decoder.decode(new Uint8Array(lineBytes));
        lineBytes = [];
        inPrivateKey = updatePrivateKeyState(lineText, inPrivateKey);
        const lineEnd = byteOffset + i + 1;
        const partLen = lineEnd - partStart;
        if ((!inPrivateKey && partLen >= TARGET_PART_BYTES) || partLen >= MAX_SAFETY_PART_BYTES) {
          ranges.push({ start: partStart, end: lineEnd });
          partStart = lineEnd;
        }
      }
    }
    byteOffset += value.length;
  }

  if (partStart < file.size) {
    ranges.push({ start: partStart, end: file.size });
  }
  return ranges;
}

async function readSliceAsText(blob) {
  const reader = blob.stream().getReader();
  const decoder = new TextDecoder("utf-8");
  let out = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    out += decoder.decode(value, { stream: true });
  }
  out += decoder.decode();
  return out;
}

async function gzipText(text) {
  if (typeof CompressionStream === "undefined") {
    throw new Error("CompressionStream is not supported in this browser.");
  }
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Response(stream).blob();
}

export async function uploadPartWithRetry(signedUrl, gzippedBlob, fetchFn = fetch) {
  const delays = [100, 200, 300];
  let lastStatus = 0;
  for (let attempt = 0; attempt <= delays.length; attempt += 1) {
    try {
      const res = await fetchFn(signedUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/gzip" },
        body: gzippedBlob
      });
      if (res.ok) return attempt + 1;
      lastStatus = res.status;
    } catch {
      lastStatus = 0;
    }
    if (attempt < delays.length) {
      await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
    }
  }
  throw new Error(`Part upload failed after retries (status ${lastStatus || "network"}).`);
}

if (typeof self !== "undefined") {
  self.onmessage = async (event) => {
  const msg = event.data || {};
  try {
    if (msg.type === "SCAN") {
      const ranges = await scanFileRanges(msg.file);
      self.postMessage({ type: "RANGES_READY", ranges });
      return;
    }

    if (msg.type === "UPLOAD") {
      const { file, ranges, parts } = msg;
      const counts = {};
      let totalRedacted = 0;

      for (let i = 0; i < parts.length; i += 1) {
        const range = ranges[i];
        const rawPartText = await readSliceAsText(file.slice(range.start, range.end));
        const scrubbed = scrub(rawPartText);
        for (const [cat, count] of Object.entries(scrubbed.counts)) {
          counts[cat] = (counts[cat] || 0) + count;
          totalRedacted += count;
        }
        const gzipped = await gzipText(scrubbed.text);
        await uploadPartWithRetry(parts[i].signedUrl, gzipped);
        self.postMessage({
          type: "PROGRESS",
          doneParts: i + 1,
          totalParts: parts.length,
          counts: { ...counts },
          totalRedacted
        });
      }

      self.postMessage({ type: "UPLOADED", counts, totalRedacted });
    }
  } catch (err) {
    self.postMessage({
      type: "ERROR",
      message: err instanceof Error ? err.message : "Upload worker failed."
    });
  }
  };
}
