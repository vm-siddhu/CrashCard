import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  analyzeLogWithMeta,
  getCoreReadyMessage,
  getKnownErrorById,
  MAX_INPUT_BYTES,
  MAX_INPUT_LINES,
  measureInput,
  preprocessInput,
  scrub
} from "@crashcard/core";

function buildBenchmarkLog(lineTarget = 20_000): string {
  const lines: string[] = [];
  for (let i = 0; i < lineTarget - 6; i++) {
    const sec = String(i % 60).padStart(2, "0");
    lines.push(
      `2026-12-10T22:00:${sec}.100Z INFO  [http] GET /api/health req=${i} status=200`
    );
  }
  lines.splice(
    120,
    0,
    "2026-12-10T22:00:05.000Z INFO  [cfg] DATABASE_URL=postgres://svc:pw_demo@db.example.com:5432/app",
    "2026-12-10T22:00:05.100Z ERROR [db] Error: connect ECONNREFUSED 198.51.100.42:5432",
    "2026-12-10T22:00:05.200Z ERROR [http] GET /api/cards -> 500 Internal Server Error",
    "2026-12-10T22:00:05.300Z ERROR [http] POST /api/analyze -> 500 Internal Server Error",
    "2026-12-10T22:00:05.400Z WARN  [pool] Retry attempt 1 timed out",
    "2026-12-10T22:00:05.500Z FATAL [proc] Process exited with status 1"
  );
  return lines.join("\n");
}

function runPipelineWithTiming(label: string, rawText: string, runAll: boolean, showFull: boolean): void {
  const metrics = measureInput(rawText);

  const tStart = performance.now();
  const preprocessed = preprocessInput(rawText);
  const firstPass = scrub(preprocessed.text);
  const tAfterScrub = performance.now();

  const secondPass = scrub(firstPass.text);
  const idempotent = secondPass.text === firstPass.text;

  const analysisMeta = analyzeLogWithMeta(firstPass.text, {
    runScope: runAll ? "all" : "last"
  });
  const tEnd = performance.now();

  const scrubMs = Number((tAfterScrub - tStart).toFixed(2));
  const analyzeMs = Number((tEnd - tAfterScrub).toFixed(2));
  const totalMs = Number((tEnd - tStart).toFixed(2));
  const { result } = analysisMeta;

  console.log(`\nInput: ${label}`);
  console.log(
    `Size: ${metrics.byteLength} bytes | Lines: ${metrics.lineCount} | Truncated lines: ${preprocessed.truncatedLinesCount}`
  );
  console.log(`Timings: scrub=${scrubMs} ms | analyze=${analyzeMs} ms | total=${totalMs} ms`);
  console.log("Redaction counts:", firstPass.counts);
  console.log(`Idempotence check: ${idempotent ? "PASS" : "FAIL"}`);

  if (!idempotent) {
    process.exitCode = 1;
  }

  console.log("\n--- Domino Analysis (Offline) ---");
  console.log(
    `Has failure: ${result.hasFailure} | Confidence: ${result.ruleConfidence} | Runs detected: ${analysisMeta.runCount} (showing: ${analysisMeta.activeRunScope})`
  );
  console.log(
    `Tool hint: ${result.toolHint ?? "none"} | Line-order fallback: ${result.usedLineOrderFallback} | Cut-off start: ${result.truncatedStartNotice}`
  );

  if (!result.hasFailure) {
    console.log("Result: No failure found.");
  } else if (result.trigger) {
    const known = getKnownErrorById(result.trigger.knownErrorId);
    console.log(
      `Primary Trigger [line ${result.trigger.pattern.firstLine}, score ${result.trigger.score}, class ${result.trigger.pattern.classKey ?? "unknown"}]: ${result.trigger.pattern.sample}`
    );
    if (known) {
      console.log(`Known Error Match: ${known.title} (${known.id})`);
    }
    if (result.runnerUp) {
      console.log(
        `Runner-Up [line ${result.runnerUp.pattern.firstLine}, score ${result.runnerUp.score}]: ${result.runnerUp.pattern.sample}`
      );
    }
    console.log(
      `Cascade symptoms: ${result.cascadeTotalEvents} event(s) collapsed into ${result.cascadeGroups.length} group(s)`
    );
  }

  console.log(`Timeline buckets: ${result.timeline.length}`);

  if (showFull) {
    console.log("\n--- Scrubbed Output ---");
    console.log(firstPass.text);
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const showFull = args.includes("--full");
  const runAll = args.includes("--all-runs");
  const runBenchmark = args.includes("--benchmark");
  const fileArg = args.find((arg) => !arg.startsWith("--"));

  console.log(getCoreReadyMessage("scripts/play.ts"));
  console.log(`Limits: maxBytes=${MAX_INPUT_BYTES}, maxLines=${MAX_INPUT_LINES}`);

  if (runBenchmark) {
    const bigLog = buildBenchmarkLog(20_000);
    runPipelineWithTiming("synthetic-20000-line-benchmark", bigLog, runAll, false);
    return;
  }

  if (!fileArg) {
    console.log("Usage: npm run play -- <path-to-log> [--full] [--all-runs] | --benchmark");
    return;
  }

  const resolvedPath = path.resolve(process.cwd(), fileArg);
  const rawText = await readFile(resolvedPath, "utf8");
  runPipelineWithTiming(fileArg, rawText, runAll, showFull);
}

main().catch((err: unknown) => {
  console.error("play.ts error:", err instanceof Error ? err.message : "Unknown error");
  process.exitCode = 1;
});
