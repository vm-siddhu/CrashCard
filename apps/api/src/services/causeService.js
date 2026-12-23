import { matchKnownError } from "@crashcard/core";
import { hasUsableGeminiKey } from "../config/env.js";
import { consumeAiBudget } from "./aiBudget.js";
import { filterDangerousDiagnosisCommands } from "./commandFilter.js";
import { buildFallbackDiagnosis, generateAiDiagnosis } from "./llm.js";

function buildRuleShortlist(event, fingerprint) {
  const sample = event.stack ? `${event.message}\n${event.stack}` : event.message;
  const known = matchKnownError(sample);
  const lines = sample.split(/\r?\n/).slice(0, 12).map((text, idx) => ({ lineNumber: idx + 1, text }));
  return {
    candidates: [
      {
        id: "trig-1",
        score: 100,
        pattern: {
          signature: fingerprint.exactKey,
          classKey: fingerprint.classKey || known?.classKey || null,
          severity: event.severity || "ERROR",
          count: 1,
          firstLine: 1,
          lastLine: lines.length,
          sample: event.message.slice(0, 240)
        },
        knownErrorId: known?.id,
        contextLines: lines
      }
    ],
    topPatterns: [],
    ruleConfidence: known ? "high" : "medium"
  };
}

export async function resolveIncidentCause(env, event, fingerprint) {
  const shortlist = buildRuleShortlist(event, fingerprint);
  if (hasUsableGeminiKey(env)) {
    const budget = await consumeAiBudget(env, "worker");
    if (budget.allowed) {
      try {
        const ai = await generateAiDiagnosis(env, shortlist);
        return filterDangerousDiagnosisCommands(ai);
      } catch {
        // Fall through cleanly to deterministic offline rules when AI fails.
      }
    }
  }
  return filterDangerousDiagnosisCommands(buildFallbackDiagnosis(shortlist));
}
