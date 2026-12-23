export * from "./constants.js";
export * from "./types.js";
export * from "./scrub/preprocess.js";
export {
  scrub,
  scrubWithDetails,
  type DetailedRedactionMatch,
  type DetailedScrubResult,
  type ScrubOptions
} from "./scrub/index.js";
export {
  KNOWN_ERRORS,
  getKnownErrorById,
  matchKnownError,
  type KnownErrorEntry
} from "./knowledge/knownErrors.js";
export {
  analyzeLog,
  analyzeLogWithMeta,
  type AnalyzeLogMetaOutput,
  type AnalyzeOptions
} from "./parse/index.js";
export {
  extractErrorGroups,
  type ExtractedUploadErrorGroup
} from "./parse/extractErrors.js";
export {
  buildExactFingerprintBase,
  computeTriggerFingerprint,
  isLowSpecificityError,
  sha256WebCryptoHex
} from "./fingerprint.js";

/**
 * Pure helper used to verify that both apps/web and apps/api
 * resolve and execute @crashcard/core cleanly.
 */
export function getCoreReadyMessage(consumerName: string): string {
  const cleanName = consumerName.trim() || "unknown";
  return `@crashcard/core ready for ${cleanName}`;
}
