import postgresRefusedLog from "../../../../samples/01-postgres-refused.log?raw";
import renderMissingEnvLog from "../../../../samples/02-render-missing-env.log?raw";
import vercelTsBuildFailLog from "../../../../samples/03-vercel-ts-build-fail.log?raw";
import npmEresolveLog from "../../../../samples/04-npm-eresolve.log?raw";
import pythonModuleNotFoundLog from "../../../../samples/05-python-module-not-found.log?raw";
import nodeOomEaddrinuseLog from "../../../../samples/06-node-oom-eaddrinuse.log?raw";
import healthyDeployLog from "../../../../samples/07-healthy-deploy.log?raw";

export interface SampleLogItem {
  id: string;
  title: string;
  subtitle: string;
  isHealthy?: boolean;
  content: string;
}

export const ALL_SAMPLES: readonly SampleLogItem[] = [
  {
    id: "01-postgres-refused",
    title: "01 · Postgres ECONNREFUSED",
    subtitle: "DB connection refused + HTTP 500 wave, DB URL, AWS dummy key, email & path",
    content: postgresRefusedLog
  },
  {
    id: "02-render-missing-env",
    title: "02 · Render Missing Env",
    subtitle: "Missing DATABASE_URL, Bearer token, JWT secret, high-entropy salt, localhost DSN",
    content: renderMissingEnvLog
  },
  {
    id: "03-vercel-ts-build-fail",
    title: "03 · Vercel TS Build Fail",
    subtitle: "TypeScript TS2307 missing module + cascading TS2339 & Vite build exit",
    content: vercelTsBuildFailLog
  },
  {
    id: "04-npm-eresolve",
    title: "04 · npm ERESOLVE",
    subtitle: "Peer dependency conflict + npm WARN deprecation noise",
    content: npmEresolveLog
  },
  {
    id: "05-python-module-not-found",
    title: "05 · Python Traceback",
    subtitle: "Multi-line Python Traceback -> ModuleNotFoundError: psycopg2",
    content: pythonModuleNotFoundLog
  },
  {
    id: "06-node-oom-eaddrinuse",
    title: "06 · Node OOM / EADDRINUSE",
    subtitle: "Multi-run log: Run 1 EADDRINUSE, Run 2 JS heap OOM + Exit 137",
    content: nodeOomEaddrinuseLog
  },
  {
    id: "07-healthy-deploy",
    title: "07 · Healthy Deploy",
    subtitle: "Clean build & startup with zero errors ('No failure found')",
    isHealthy: true,
    content: healthyDeployLog
  }
];
