import { createClient } from "@supabase/supabase-js";
import { hasUsableSupabaseEnv } from "../config/env.js";
import { getSupabaseAdminClient } from "../lib/supabase.js";
import { HttpError } from "../middleware/errorHandler.js";

// Use a fresh stateless client per sign-in/sign-up so sessions never bleed across requests.
function createStatelessAuthClient(env) {
  if (!hasUsableSupabaseEnv(env) || !env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new HttpError(503, "SUPABASE_NOT_CONFIGURED", "Auth is not configured on the API server.");
  }
  const url = new URL(env.SUPABASE_URL.trim().replace(/^["']|["']$/g, "")).origin;
  const key = env.SUPABASE_SERVICE_ROLE_KEY.trim().replace(/^["']|["']$/g, "");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
}

function formatSessionResponse(user, session) {
  return {
    user: { id: user.id, email: user.email || "" },
    accessToken: session?.access_token || null,
    expiresAt: session?.expires_at || null,
    requiresEmailConfirmation: !session
  };
}

export async function signUpUser(env, email, password) {
  const client = createStatelessAuthClient(env);
  const { data, error } = await client.auth.signUp({ email, password });

  if (error || !data.user) {
    throw new HttpError(
      400,
      "SIGNUP_FAILED",
      "Unable to create account. Check your email or password and try again."
    );
  }

  return formatSessionResponse(data.user, data.session);
}

export async function signInUser(env, email, password) {
  const client = createStatelessAuthClient(env);
  const { data, error } = await client.auth.signInWithPassword({ email, password });

  if (error || !data.user || !data.session) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }

  return formatSessionResponse(data.user, data.session);
}

export async function verifyUserToken(env, accessToken) {
  const admin = getSupabaseAdminClient(env);
  const { data, error } = await admin.auth.getUser(accessToken);

  if (error || !data?.user) {
    throw new HttpError(401, "UNAUTHORIZED", "Invalid or expired session token.");
  }

  return {
    id: data.user.id,
    email: data.user.email || ""
  };
}
