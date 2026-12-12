const AUTH_STORAGE_KEY = "crashcard_auth_session";

export function loadAuthSession() {
  try {
    const raw = window.sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.accessToken !== "string" || !parsed.user?.id) {
      return null;
    }
    if (typeof parsed.expiresAt === "number" && parsed.expiresAt * 1000 <= Date.now()) {
      window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveAuthSession(session) {
  try {
    if (!session?.accessToken) return;
    window.sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors in restricted browsing modes.
  }
}

export function clearAuthSession() {
  try {
    window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}
