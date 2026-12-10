import { getCoreReadyMessage, MAX_INPUT_BYTES, MAX_INPUT_LINES } from "@crashcard/core";

function main(): void {
  const args = process.argv.slice(2);
  console.log(getCoreReadyMessage("scripts/play.ts"));
  console.log(
    `Configured limits: maxBytes=${MAX_INPUT_BYTES}, maxLines=${MAX_INPUT_LINES}`
  );
  if (args.length > 0) {
    console.log(`Requested input path: ${args[0]} (log parsing arrives in Phase 1/2)`);
  }
}

main();
