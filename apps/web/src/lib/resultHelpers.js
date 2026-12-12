export function buildFallbackDiagnosis(analysis, knownError) {
  const trigger = analysis.trigger;
  if (!trigger) return null;

  return {
    triggerId: trigger.id,
    headline: knownError ? knownError.title : "Primary failure trigger detected",
    explanation: knownError
      ? knownError.summary
      : `Earliest ${trigger.pattern.severity} line ${trigger.pattern.firstLine}: ${trigger.pattern.sample}`,
    whyThisIsTheTrigger: knownError
      ? `Matched offline rule ${knownError.classKey} at line ${trigger.pattern.firstLine}.`
      : `Ranked highest by domino scoring (score ${trigger.score}).`,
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
