import postgresRefusedLog from "../../../../samples/01-postgres-refused.log?raw";
import renderMissingEnvLog from "../../../../samples/02-render-missing-env.log?raw";

export interface SampleLogItem {
  id: string;
  title: string;
  subtitle: string;
  content: string;
}

export const PHASE_1_SAMPLES: readonly SampleLogItem[] = [
  {
    id: "01-postgres-refused",
    title: "01 · Postgres ECONNREFUSED",
    subtitle: "DB connection failure + 500 cascade, DB URL, AWS key, email, Windows path, SHA & UUID",
    content: postgresRefusedLog
  },
  {
    id: "02-render-missing-env",
    title: "02 · Render Missing Env",
    subtitle: "Missing DATABASE_URL, Bearer token, JWT secret, high-entropy salt, localhost DSN",
    content: renderMissingEnvLog
  }
];
