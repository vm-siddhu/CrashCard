const EXISTING_LABEL_REGEX = /^\[[A-Z][A-Z0-9_]*_\d+\]$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX_SHA_REGEX = /^[0-9a-f]{7,64}$/i;
const BUNDLER_CHUNK_REGEX = /\.(?:js|mjs|cjs|css|map|wasm|png|jpg|svg|woff2?)$/i;
const CAMEL_OR_PASCAL_REGEX = /^(?:[a-z]+[A-Z][a-zA-Z]*|[A-Z][a-z]+(?:[A-Z][a-z]+)+)$/;
const SNAKE_OR_KEBAB_WORDS_REGEX = /^[a-z]+(?:[_-][a-z]+){2,}$/;
const SCREAMING_SNAKE_WORDS_REGEX = /^[A-Z]+(?:_[A-Z]+)+$/;

export const LOOPBACK_IPS = new Set(["127.0.0.1", "0.0.0.0", "::1"]);
export const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

export function isExistingLabel(value: string): boolean {
  return EXISTING_LABEL_REGEX.test(value.trim());
}

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function isGitShaInContext(value: string, text: string, start: number): boolean {
  if (!HEX_SHA_REGEX.test(value)) return false;
  // Standard full Git SHA-1 (40 hex) or SHA-256 (64 hex)
  if (value.length === 40 || value.length === 64) return true;
  const before = text.slice(Math.max(0, start - 32), start).toLowerCase();
  return /\b(?:commit|sha|head|rev|revision|merge|checkout|ref)\b/.test(before);
}

export function isIntegrityHashContext(text: string, start: number): boolean {
  const before = text.slice(Math.max(0, start - 20), start).toLowerCase();
  return /(?:sha512|sha384|sha256|sha1)-$/.test(before) || /\bintegrity\b/.test(before);
}

export function isBundlerChunkToken(text: string, start: number, end: number): boolean {
  const after = text.slice(end, Math.min(text.length, end + 16));
  const before = text.slice(Math.max(0, start - 32), start);
  if (BUNDLER_CHUNK_REGEX.test(after)) return true;
  if (/[/\\](?:assets|chunks|_next|static|dist)[/\\][^/\s]*$/i.test(before)) return true;
  return false;
}

export function isVersionStringContext(text: string, start: number, end: number): boolean {
  const before = text.slice(Math.max(0, start - 24), start).toLowerCase();
  const after = text.slice(end, Math.min(text.length, end + 16)).toLowerCase();
  if (/(?:^|[\s"'(@=:])v$/i.test(before)) return true;
  if (/\b(?:version|ver|release|build|sdk|node|npm|python|postgres|redis|nginx)\s*[:=@v\s-]*$/.test(before)) {
    return true;
  }
  if (/^(?:-[a-z0-9]+|\.\d+)/.test(after)) return true;
  return false;
}

export function isHarmlessCodeIdentifier(value: string, text: string, start: number, end: number): boolean {
  if (CAMEL_OR_PASCAL_REGEX.test(value)) return true;
  if (SNAKE_OR_KEBAB_WORDS_REGEX.test(value)) return true;
  if (SCREAMING_SNAKE_WORDS_REGEX.test(value)) return true;

  // Inside a slash-separated path without credentials
  const prevChar = start > 0 ? text[start - 1] : "";
  const nextChar = end < text.length ? text[end] : "";
  if ((prevChar === "/" || prevChar === "\\") && (nextChar === "/" || nextChar === "\\")) {
    return true;
  }

  return false;
}

export const IGNORED_KEY_VALUES = new Set([
  "",
  "true",
  "false",
  "null",
  "undefined",
  "none",
  "nil",
  "empty",
  "redacted",
  "hidden",
  "masked",
  "unset",
  "missing",
  "required",
  "invalid",
  "expired",
  "failed",
  "error",
  "denied",
  "rejected",
  "unauthorized",
  "forbidden",
  "expected",
  "unknown",
  "ok",
  "success",
  "valid",
  "enabled",
  "disabled",
  "configured",
  "loaded",
  "found",
  "string",
  "number",
  "boolean",
  "object",
  "array"
]);

export function shouldSkipKeyValue(rawValue: string, isQuoted: boolean): boolean {
  const trimmed = rawValue.trim();
  if (trimmed.length === 0) return true;
  if (isExistingLabel(trimmed)) return true;
  if (IGNORED_KEY_VALUES.has(trimmed.toLowerCase())) return true;
  // Tiny integers (0..999)
  if (/^\d{1,3}$/.test(trimmed)) return true;
  // Very short unquoted single words like "no" or "ok"
  if (!isQuoted && trimmed.length < 4) return true;
  return false;
}
