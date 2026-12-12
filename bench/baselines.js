// Simple baseline heuristics and scoring helpers for bench/run.js.

const ERROR_LINE_PATTERN =
  /\b(error|fatal|exception|traceback|panic|failed|econnrefused|enoent|eaddrinuse|eresolve)\b/i;

export function findFirstErrorLine(scrubbedText) {
  const lines = scrubbedText.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    if (ERROR_LINE_PATTERN.test(line)) {
      return { lineNumber: i + 1, text: line };
    }
  }

  return null;
}

export function findLastErrorLine(scrubbedText) {
  const lines = scrubbedText.split(/\r?\n/);

  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i].trim();
    if (!line) continue;
    if (ERROR_LINE_PATTERN.test(line)) {
      return { lineNumber: i + 1, text: line };
    }
  }

  return null;
}

export function doesPredictionMatch(prediction, labelCase) {
  if (!prediction) return false;

  if (typeof labelCase.trueTriggerLine === "number") {
    if (prediction.lineNumber === labelCase.trueTriggerLine) return true;
    if (
      Array.isArray(prediction.evidenceLines) &&
      prediction.evidenceLines.includes(labelCase.trueTriggerLine)
    ) {
      return true;
    }
  }

  if (labelCase.trueKnownErrorId && prediction.knownErrorId === labelCase.trueKnownErrorId) {
    return true;
  }

  const haystack =
    `${prediction.headline || ""} ${prediction.text || ""} ${prediction.knownErrorId || ""}`.toLowerCase();
  return labelCase.trueCauseKeywords.some((keyword) =>
    haystack.includes(keyword.toLowerCase())
  );
}

export function summarizeMethod(name, rows) {
  const skipped = rows.filter((item) => item.skipped).length;
  const errors = rows.filter((item) => item.error).length;
  const evaluated = rows.filter((item) => !item.skipped && !item.error);
  const correct = evaluated.filter((item) => item.correct).length;
  const accuracyPct =
    evaluated.length > 0 ? Number(((correct / evaluated.length) * 100).toFixed(1)) : null;

  return {
    method: name,
    evaluated: evaluated.length,
    correct,
    accuracyPct,
    skipped,
    errors
  };
}

export function parseSplitArg(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--split" && argv[i + 1]) return argv[i + 1];
    if (arg.startsWith("--split=")) return arg.slice("--split=".length);
  }
  return null;
}
