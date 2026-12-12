import path from "node:path";
import { fileURLToPath } from "node:url";
import { getCoreReadyMessage } from "@crashcard/core";
import { app, createApp } from "./app.js";
import { loadEnv } from "./config/env.js";

export { app, createApp };

const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  const env = loadEnv();
  app.listen(env.PORT, () => {
    console.log(getCoreReadyMessage("apps/api"));
    console.log(`CrashCard API listening on http://localhost:${env.PORT}`);
  });
}
