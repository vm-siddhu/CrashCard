const DEVICE_ID_STORAGE_KEY = "crashcard_device_id";
const VALID_DEVICE_ID_REGEX = /^[A-Za-z0-9_-]{8,128}$/;

function createRandomUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && VALID_DEVICE_ID_REGEX.test(existing)) {
      return existing;
    }
    const created = createRandomUuid();
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return createRandomUuid();
  }
}

export function formatRelativeAge(isoDate: string): string {
  const createdMs = new Date(isoDate).getTime();
  if (Number.isNaN(createdMs)) return "recently";
  const diffDays = Math.max(0, Math.floor((Date.now() - createdMs) / (24 * 60 * 60 * 1000)));
  if (diffDays === 0) return "today";
  if (diffDays === 1) return "1 day ago";
  return `${diffDays} days ago`;
}
