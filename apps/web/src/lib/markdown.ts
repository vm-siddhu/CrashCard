import type { CardPayload } from "@crashcard/core";

export function formatRedactionBadgeText(counts: Record<string, number>): string {
  const entries = Object.entries(counts).filter(([, count]) => count > 0);
  if (entries.length === 0) {
    return "0 items auto-masked (verify manually)";
  }
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  const parts = entries.map(([cat, count]) => `${count} ${cat.toLowerCase().replace(/_/g, " ")}`);
  return `${total} item${total === 1 ? "" : "s"} masked (${parts.join(", ")})`;
}

export function formatCardAsMarkdown(
  payload: CardPayload,
  redactionSummary: Record<string, number>,
  cardUrl?: string
): string {
  const lines: string[] = [];
  const headline = payload.diagnosis?.headline ?? `CrashCard Trigger: ${payload.trigger.pattern.classKey ?? payload.trigger.pattern.severity}`;

  lines.push(`# ${headline}`);
  lines.push("");
  lines.push(
    `**Severity:** ${payload.trigger.pattern.severity} | **Confidence:** ${payload.diagnosis?.confidence ?? payload.ruleConfidence}${payload.toolHint ? ` | **Tool:** ${payload.toolHint}` : ""}`
  );
  lines.push(`**Trigger Line:** ${payload.trigger.pattern.firstLine}`);
  lines.push(`**Privacy:** ${formatRedactionBadgeText(redactionSummary)}`);
  if (cardUrl) {
    lines.push(`**Debug Card:** ${cardUrl}`);
  }
  lines.push("");

  lines.push("## Trigger Line");
  lines.push("```text");
  lines.push(payload.trigger.pattern.sample);
  lines.push("```");
  lines.push("");

  if (payload.diagnosis) {
    lines.push("## Diagnosis");
    lines.push(payload.diagnosis.explanation);
    lines.push("");
    lines.push(`**Why this is the trigger:** ${payload.diagnosis.whyThisIsTheTrigger}`);
    lines.push("");

    if (payload.diagnosis.fixes.length > 0) {
      lines.push("## Fix Checklist");
      for (const fix of payload.diagnosis.fixes) {
        lines.push(`- [ ] ${fix.step}`);
        if (fix.command) {
          lines.push(`  - Command: \`${fix.command}\``);
        }
        if (fix.caution) {
          lines.push(`  - Caution: ${fix.caution}`);
        }
      }
      lines.push("");
    }
  }

  if (payload.cascadeTotalEvents > 0) {
    lines.push(
      `## Cascading Symptoms (${payload.cascadeTotalEvents} event(s) in ${payload.cascadeGroups.length} group(s))`
    );
    for (const group of payload.cascadeGroups) {
      lines.push(`- ${group.severity} (${group.count}x, lines ${group.firstLine}-${group.lastLine}): ${group.sample}`);
    }
    lines.push("");
  }

  return lines.join("\n").trim() + "\n";
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback if Clipboard API is restricted.
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.top = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}
