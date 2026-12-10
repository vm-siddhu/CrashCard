import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { hasUsableSupabaseEnv, type AppEnv } from "../config/env.js";
import { HttpError } from "../middleware/errorHandler.js";

let cachedClient: SupabaseClient | null = null;
let cachedKeySignature = "";

export function getSupabaseAdminClient(env: AppEnv): SupabaseClient {
  if (!hasUsableSupabaseEnv(env) || !env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new HttpError(
      503,
      "SUPABASE_NOT_CONFIGURED",
      "Supabase storage is not configured on the API server."
    );
  }

  let normalizedUrl: string;
  try {
    normalizedUrl = new URL(env.SUPABASE_URL.trim().replace(/^["']|["']$/g, "")).origin;
  } catch {
    throw new HttpError(
      503,
      "SUPABASE_NOT_CONFIGURED",
      "SUPABASE_URL on the API server is not a valid URL."
    );
  }

  const normalizedKey = env.SUPABASE_SERVICE_ROLE_KEY.trim().replace(/^["']|["']$/g, "");
  const signature = `${normalizedUrl}\u0000${normalizedKey}`;
  if (!cachedClient || cachedKeySignature !== signature) {
    cachedClient = createClient(normalizedUrl, normalizedKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });
    cachedKeySignature = signature;
  }

  return cachedClient;
}
