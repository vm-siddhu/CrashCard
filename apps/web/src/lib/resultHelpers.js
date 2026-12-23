export function sanitizeUserFacingCopy(text) {
  if (!text || typeof text !== "string") return "";
  const cleaned = text
    .replace(/\(\s*(?:candidate|trigger|pattern)?\s*\b(?:trig|pat)-\d+\b\s*\)/gi, "")
    .replace(/\b(?:candidate|trigger|pattern)\s+(?:trig|pat)-\d+\b/gi, "this trigger")
    .replace(/\b(?:trig|pat)-\d+\b/gi, "the primary trigger")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned.replace(/^[a-z]/, (ch) => ch.toUpperCase());
}

export function sanitizeDiagnosis(diagnosis) {
  if (!diagnosis) return null;
  return {
    ...diagnosis,
    headline: sanitizeUserFacingCopy(diagnosis.headline),
    explanation: sanitizeUserFacingCopy(diagnosis.explanation),
    whyThisIsTheTrigger: sanitizeUserFacingCopy(diagnosis.whyThisIsTheTrigger)
  };
}

export function buildFallbackDiagnosis(analysis, knownError) {
  const trigger = analysis.trigger;
  if (!trigger) return null;

  return {
    triggerId: trigger.id,
    headline: knownError ? knownError.title : "Primary failure trigger detected",
    explanation: knownError
      ? knownError.summary
      : `Earliest ${trigger.pattern.severity} at line ${trigger.pattern.firstLine}: ${trigger.pattern.sample}`,
    whyThisIsTheTrigger: knownError
      ? `Matched offline rule ${knownError.classKey} at line ${trigger.pattern.firstLine}.`
      : `Ranked highest by root-cause scoring at line ${trigger.pattern.firstLine}.`,
    confidence: analysis.ruleConfidence,
    fixes: knownError
      ? knownError.suggestedFixes.map((fix) => ({ ...fix }))
      : [{ step: `Inspect lines around line ${trigger.pattern.firstLine}.` }],
    evidenceLines: [trigger.pattern.firstLine]
  };
}

export function buildCardPayload(analysis, diagnosis) {
  if (!analysis.trigger) return null;

  return {
    trigger: analysis.trigger,
    runnerUp: analysis.runnerUp,
    cascadeGroups: analysis.cascadeGroups,
    cascadeTotalEvents: analysis.cascadeTotalEvents,
    timeline: analysis.timeline,
    usedLineOrderFallback: analysis.usedLineOrderFallback,
    ruleConfidence: analysis.ruleConfidence,
    toolHint: analysis.toolHint,
    diagnosis: diagnosis || undefined
  };
}
