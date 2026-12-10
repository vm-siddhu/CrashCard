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

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const showFull = args.includes("--full");
  const runAll = args.includes("--all-runs");
  const fileArg = args.find((arg) => !arg.startsWith("--"));

  console.log(getCoreReadyMessage("scripts/play.ts"));
  console.log(`Limits: maxBytes=${MAX_INPUT_BYTES}, maxLines=${MAX_INPUT_LINES}`);

  if (!fileArg) {
    console.log("Usage: npm run play -- <path-to-log> [--full] [--all-runs]");
    return;
  }

  const resolvedPath = path.resolve(process.cwd(), fileArg);
  const rawText = await readFile(resolvedPath, "utf8");
  const metrics = measureInput(rawText);
  const preprocessed = preprocessInput(rawText);
  const firstPass = scrub(preprocessed.text);
  const secondPass = scrub(firstPass.text);
  const idempotent = secondPass.text === firstPass.text;

  const analysisMeta = analyzeLogWithMeta(firstPass.text, {
    runScope: runAll ? "all" : "last"
  });
  const { result } = analysisMeta;

  console.log(`\nFile: ${fileArg}`);
  console.log(
    `Size: ${metrics.byteLength} bytes | Lines: ${metrics.lineCount} | Truncated lines: ${preprocessed.truncatedLinesCount}`
  );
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

main().catch((err: unknown) => {
  console.error("play.ts error:", err instanceof Error ? err.message : "Unknown error");
  process.exitCode = 1;
});
