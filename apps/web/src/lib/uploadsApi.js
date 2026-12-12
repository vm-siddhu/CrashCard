const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:4000"
).replace(/\/+$/, "");

async function uploadApiFetch(path, options = {}, token) {
  const headers = { ...(options.headers || {}) };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(payload?.error?.message || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

export function startLargeUpload(token, { projectId, totalParts, fileSizeBytes }) {
  return uploadApiFetch(
    "/api/uploads",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId, totalParts, fileSizeBytes })
    },
    token
  );
}

export function completeLargeUpload(token, uploadId) {
  return uploadApiFetch(`/api/uploads/${uploadId}/complete`, { method: "POST" }, token);
}

export function fetchUploadStatus(token, uploadId) {
  return uploadApiFetch(`/api/uploads/${uploadId}`, { method: "GET" }, token);
}

export function pollUploadUntilDone(token, uploadId, onTick, onDone, onError) {
  const timer = setInterval(async () => {
    try {
      const data = await fetchUploadStatus(token, uploadId);
      onTick(data.upload);
      if (data.upload.status === "completed" || data.upload.status === "failed") {
        clearInterval(timer);
        onDone(data.upload);
      }
    } catch (err) {
      clearInterval(timer);
      onError(err);
    }
  }, 1500);
  return () => clearInterval(timer);
}

export function runUploadWorkerTask(file, onScan, onProgress) {
  const worker = new Worker(new URL("../workers/uploadWorker.js", import.meta.url), {
    type: "module"
  });
  return new Promise((resolve, reject) => {
    worker.onerror = () => {
      worker.terminate();
      reject(new Error("Upload worker failed."));
    };
    worker.onmessage = async (event) => {
      const msg = event.data || {};
      if (msg.type === "ERROR") {
        worker.terminate();
        reject(new Error(msg.message));
        return;
      }
      if (msg.type === "RANGES_READY") {
        try {
          const uploadSpec = await onScan(msg.ranges);
          worker.postMessage({ type: "UPLOAD", file, ranges: msg.ranges, parts: uploadSpec.parts });
        } catch (err) {
          worker.terminate();
          reject(err);
        }
      } else if (msg.type === "PROGRESS") {
        onProgress(msg);
      } else if (msg.type === "UPLOADED") {
        worker.terminate();
        resolve(msg);
      }
    };
    worker.postMessage({ type: "SCAN", file });
  });
}
