import type { Diagnosis, DiagnosisFix } from "@crashcard/core";

interface DangerousPatternRule {
  label: string;
  regex: RegExp;
}

const DANGEROUS_COMMAND_RULES: readonly DangerousPatternRule[] = [
  { label: "recursive force delete (rm -rf)", regex: /\brm\s+-[a-z]*[rf][a-z]*[rf]\b/i },
  { label: "force git push", regex: /\bgit\s+push\b[^\n]*(?:--force|-f)\b/i },
  { label: "destructive SQL DROP", regex: /\bDROP\s+(?:TABLE|DATABASE|SCHEMA|INDEX)\b/i },
  { label: "world-writable chmod -R 777", regex: /\bchmod\s+-R\s+777\b/i },
  { label: "privileged sudo execution", regex: /(?:^|\s|;|&|\|)sudo\s+/i },
  { label: "piped remote shell execution", regex: /\b(?:curl|wget)\b[^\n]*\|\s*(?:ba|z|da)?sh\b/i },
  { label: "raw disk overwrite (mkfs / dd)", regex: /\b(?:mkfs(?:\.[a-z0-9]+)?|dd\s+if=)\b/i }
];

export function findDangerousCommandReason(command: string): string | null {
  for (const rule of DANGEROUS_COMMAND_RULES) {
    if (rule.regex.test(command)) {
      return rule.label;
    }
  }
  return null;
}

export function sanitizeDiagnosisFixes(fixes: readonly DiagnosisFix[]): DiagnosisFix[] {
  return fixes.map((fix) => {
    if (!fix.command) return fix;
    const matchedReason = findDangerousCommandReason(fix.command);
    if (!matchedReason) return fix;

    const existingCaution = fix.caution ? `${fix.caution} ` : "";
    return {
      step: fix.step,
      caution: `${existingCaution}Removed potentially destructive suggested command (${matchedReason}). Review safely before running manual changes.`
    };
  });
}

export function filterDangerousDiagnosisCommands(diagnosis: Diagnosis): Diagnosis {
  return {
    ...diagnosis,
    fixes: sanitizeDiagnosisFixes(diagnosis.fixes)
  };
}
