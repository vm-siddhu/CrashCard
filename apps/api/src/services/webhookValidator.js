import { lookup } from "node:dns/promises";
import net from "node:net";
import { HttpError } from "../middleware/errorHandler.js";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata"
]);

function isBlockedIpv4(ip) {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

export function isBlockedIpAddress(rawIp) {
  const ip = String(rawIp || "").replace(/^\[|\]$/g, "").toLowerCase();
  if (!ip) return true;
  if (ip === "::1" || ip === "::" || ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe80:")) {
    return true;
  }
  if (ip.startsWith("::ffff:")) {
    return isBlockedIpv4(ip.slice(7));
  }
  if (net.isIPv4(ip)) {
    return isBlockedIpv4(ip);
  }
  if (net.isIPv6(ip)) {
    return ip === "::1";
  }
  return false;
}

export function validateWebhookUrl(rawUrl, env) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || "").trim());
  } catch {
    throw new HttpError(400, "INVALID_WEBHOOK_URL", "Webhook URL must be a valid URL.");
  }

  const isProd = env?.NODE_ENV === "production";
  if (parsed.protocol !== "https:" && (isProd || parsed.protocol !== "http:")) {
    throw new HttpError(
      400,
      "INVALID_WEBHOOK_URL",
      isProd ? "Webhook URL must use https:// in production." : "Webhook URL must use https:// or http://."
    );
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new HttpError(400, "INVALID_WEBHOOK_URL", "Webhook URL cannot target localhost or internal hosts.");
  }

  if (net.isIP(host) && isBlockedIpAddress(host)) {
    throw new HttpError(400, "INVALID_WEBHOOK_URL", "Webhook URL cannot target private, loopback, or metadata IP addresses.");
  }

  return parsed;
}

export async function assertSafeResolvedTarget(parsedUrl) {
  const host = parsedUrl.hostname;
  if (net.isIP(host)) {
    if (isBlockedIpAddress(host)) {
      throw new HttpError(400, "INVALID_WEBHOOK_URL", "Webhook IP address is blocked.");
    }
    return;
  }
  const records = await lookup(host, { all: true }).catch(() => []);
  for (const rec of records) {
    if (isBlockedIpAddress(rec.address)) {
      throw new HttpError(400, "INVALID_WEBHOOK_URL", "Webhook hostname resolves to a blocked private or loopback IP.");
    }
  }
}
