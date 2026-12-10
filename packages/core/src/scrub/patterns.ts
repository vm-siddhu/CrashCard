export interface PatternRule {
  id: string;
  category: string;
  regex: RegExp;
  captureGroup?: number;
}

export const LAYER_A_PATTERNS: readonly PatternRule[] = [
  {
    id: "pem-private-key",
    category: "PRIVATE_KEY",
    regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g
  },
  {
    id: "aws-access-key",
    category: "API_KEY",
    regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g
  },
  {
    id: "github-classic-token",
    category: "API_KEY",
    regex: /\b(?:ghp|gho|ghs|ghr|ghu)_[A-Za-z0-9_]{20,255}\b/g
  },
  {
    id: "github-fine-grained-pat",
    category: "API_KEY",
    regex: /\bgithub_pat_[A-Za-z0-9_]{20,255}\b/g
  },
  {
    id: "stripe-key",
    category: "API_KEY",
    regex: /\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g
  },
  {
    id: "stripe-webhook-secret",
    category: "API_KEY",
    regex: /\bwhsec_[A-Za-z0-9]{16,}\b/g
  },
  {
    id: "google-api-key",
    category: "API_KEY",
    regex: /\bAIza[0-9A-Za-z\-_]{20,}\b/g
  },
  {
    id: "slack-token",
    category: "API_KEY",
    regex: /\bxox[bparse]-[0-9A-Za-z-]{10,}\b/g
  },
  {
    id: "openai-anthropic-key",
    category: "API_KEY",
    regex: /\bsk-(?:proj-|svcacct-|ant-)?[A-Za-z0-9_-]{20,}\b/g
  },
  {
    id: "sendgrid-key",
    category: "API_KEY",
    regex: /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b/g
  },
  {
    id: "twilio-key",
    category: "API_KEY",
    regex: /\b(?:AC|SK)[0-9a-f]{32}\b/g
  },
  {
    id: "npm-token",
    category: "API_KEY",
    regex: /\bnpm_[A-Za-z0-9]{30,}\b/g
  },
  {
    id: "telegram-bot-token",
    category: "API_KEY",
    regex: /\b\d{8,10}:[A-Za-z0-9_-]{35}\b/g
  },
  {
    id: "jwt-token",
    category: "TOKEN",
    regex: /\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\b/g
  },
  {
    id: "auth-header",
    category: "AUTH_TOKEN",
    regex: /\bAuthorization\s*:\s*(?:Bearer|Basic)\s+([^\s"',;]+)/gi,
    captureGroup: 1
  }
];

export const DB_URL_SCHEMES = new Set([
  "postgres",
  "postgresql",
  "mysql",
  "mongodb",
  "mongodb+srv",
  "redis",
  "rediss",
  "amqp",
  "amqps"
]);

// Matches URLs with user:pass@host[:port], e.g. postgres://user:pass@db.example.com:5432/app
export const URL_WITH_CREDS_REGEX =
  /\b([a-z][a-z0-9+.-]*):\/\/([^/\s:@]+(?::[^/\s@]+)?)@(\[[^\]]+\]|[^/\s:?#]+)/gi;

export const SENSITIVE_KEY_NAMES = [
  "password",
  "passwd",
  "secret",
  "token",
  "api_key",
  "apikey",
  "auth",
  "credential",
  "private_key",
  "access_key",
  "client_secret",
  "session",
  "cookie",
  "jwt_secret",
  "signing_key",
  "encryption_key",
  "db_pass",
  "db_password",
  "pgpassword"
] as const;

export const KEY_VALUE_SECRET_REGEX = new RegExp(
  `(?:["']?)\\b([A-Za-z0-9_.-]*(?:${SENSITIVE_KEY_NAMES.join("|")}))(?:["']?)\\s*(?:=|:)\\s*(?:"([^"\\r\\n]*)"|'([^'\\r\\n]*)'|(\\[[A-Z][A-Z0-9_]*_\\d+\\]|[^\\s,;\\r\\n"'}\\]]+))`,
  "gi"
);

export const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

export const IPV4_REGEX =
  /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g;

export const WINDOWS_USER_PATH_REGEX = /\b[A-Za-z]:\\Users\\([^\\/\r\n\s"']+)\\/g;
export const UNIX_USER_PATH_REGEX = /(?:\/home|\/Users)\/([^/\r\n\s"']+)\//g;
