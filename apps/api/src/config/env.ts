import { z } from "zod";

const emptyToUndefined = (value: unknown): unknown => {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }
  return value;
};

const envSchema = z.object({
  NODE_ENV: z.string().min(1).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().min(1).default("http://localhost:5173"),
  SUPABASE_URL: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  SUPABASE_SERVICE_ROLE_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  DATABASE_URL: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  RUN_WORKER: z.preprocess((val) => String(val).toLowerCase() === "true", z.boolean()).default(false),
  INGEST_EVENTS_PER_MINUTE: z.coerce.number().int().positive().default(2000),
  MAX_UPLOAD_MB: z.coerce.number().int().positive().max(500).default(50),
  GEMINI_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  GEMINI_MODEL: z.string().min(1).default("gemini-3.5-flash-lite"),
  AI_DAILY_GLOBAL_LIMIT: z.coerce.number().int().positive().default(200),
  AI_DAILY_IP_LIMIT: z.coerce.number().int().positive().default(20),
  CLEANUP_SECRET: z.preprocess(emptyToUndefined, z.string().min(1).optional())
});

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(source: Record<string, string | undefined> = process.env): AppEnv {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const invalidKeys = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Invalid environment configuration for: ${invalidKeys}`);
  }
  return parsed.data;
}

export function hasUsableGeminiKey(env: AppEnv): boolean {
  const key = env.GEMINI_API_KEY?.trim();
  if (!key) return false;
  const lower = key.toLowerCase();
  if (
    lower.startsWith("your-") ||
    lower.startsWith("replace-") ||
    lower.includes("placeholder") ||
    lower === "changeme"
  ) {
    return false;
  }
  return true;
}

export function hasUsableSupabaseEnv(env: AppEnv): boolean {
  const url = env.SUPABASE_URL?.trim();
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return false;
  if (url.includes("your-project.supabase.co") || key.startsWith("your-")) {
    return false;
  }
  return /^https?:\/\//i.test(url);
}

export function hasUsableDatabaseUrl(env: AppEnv): boolean {
  const dbUrl = env.DATABASE_URL?.trim();
  if (!dbUrl) return false;
  if (dbUrl.includes("your-db-password") || dbUrl.includes("your-project.supabase.co")) {
    return false;
  }
  return /^postgres(?:ql)?:\/\//i.test(dbUrl);
}
