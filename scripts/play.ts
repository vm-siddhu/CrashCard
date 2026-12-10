import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  getCoreReadyMessage,
  MAX_INPUT_BYTES,
  MAX_INPUT_LINES,
  measureInput,
  preprocessInput,
  scrub
} from "@crashcard/core";

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const showFull = args.includes("--full");
  const fileArg = args.find((arg) => !arg.startsWith("--"));

  console.log(getCoreReadyMessage("scripts/play.ts"));
  console.log(`Limits: maxBytes=${MAX_INPUT_BYTES}, maxLines=${MAX_INPUT_LINES}`);

  if (!fileArg) {
    console.log("Usage: npm run play -- <path-to-log> [--full]");
    return;
  }

  const resolvedPath = path.resolve(process.cwd(), fileArg);
  const rawText = await readFile(resolvedPath, "utf8");
  const metrics = measureInput(rawText);
  const preprocessed = preprocessInput(rawText);
  const firstPass = scrub(preprocessed.text);
  const secondPass = scrub(firstPass.text);
  const idempotent = secondPass.text === firstPass.text;

  console.log(`\nFile: ${fileArg}`);
  console.log(
    `Size: ${metrics.byteLength} bytes | Lines: ${metrics.lineCount} | Truncated lines: ${preprocessed.truncatedLinesCount}`
  );
  console.log("Redaction counts:", firstPass.counts);
  console.log(`Total redactions: ${firstPass.redactions.length}`);
  console.log(`Idempotence check (scrub(scrub(x)) === scrub(x)): ${idempotent ? "PASS" : "FAIL"}`);

  if (!idempotent) {
    process.exitCode = 1;
  }

  console.log("\n--- Scrubbed Output ---");
  if (showFull) {
    console.log(firstPass.text);
  } else {
    const previewLines = firstPass.text.split("\n").slice(0, 25).join("\n");
    console.log(previewLines);
  }
}

main().catch((err: unknown) => {
  console.error("play.ts error:", err instanceof Error ? err.message : "Unknown error");
  process.exitCode = 1;
});
