import type { CardPayload, PatternSummary } from "@crashcard/core";

export function formatLineSpan(group: Pick<PatternSummary, "firstLine" | "lastLine" | "lineNumbers">): string {
  const nums = group.lineNumbers && group.lineNumbers.length > 0
    ? Array.from(new Set(group.lineNumbers)).sort((a, b) => a - b)
    : [];
  if (nums.length === 1) return `line ${nums[0]}`;
  if (nums.length > 1) {
    const isContiguous = nums[nums.length - 1]! - nums[0]! + 1 === nums.length;
    if (isContiguous) return `lines ${nums[0]}-${nums[nums.length - 1]}`;
    if (nums.length <= 6) return `lines ${nums.join(", ")}`;
    return `lines ${nums.slice(0, 5).join(", ")} (+${nums.length - 5} more)`;
  }
  return group.firstLine === group.lastLine
    ? `line ${group.firstLine}`
    : `lines ${group.firstLine}-${group.lastLine}`;
}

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
      lines.push(`- ${group.severity} (${group.count}x, ${formatLineSpan(group)}): ${group.sample}`);
    }
    lines.push("");
  }

  return lines.join("\n").trim() + "\n";
}

export function formatForAiAgent(payload: CardPayload): string {
  const triggerLine = payload.trigger.pattern.firstLine;
  const contextWindow = payload.trigger.contextLines
    .filter((l) => l.lineNumber >= triggerLine - 5 && l.lineNumber <= triggerLine + 5)
    .map((l) => `${l.lineNumber}: ${l.text}`)
    .join("\n");
  const headline = payload.diagnosis?.headline ?? payload.trigger.pattern.sample;
  const tags = [payload.trigger.pattern.severity, payload.toolHint, `Line ${triggerLine}`].filter(Boolean).join(" | ");
  const lines = [
    `Root Cause: ${headline}`,
    `Context: ${tags}`,
    "",
    "Redacted Trigger & Surrounding Lines (±5):",
    "```log",
    contextWindow || `${triggerLine}: ${payload.trigger.pattern.sample}`,
    "```"
  ];
  if (payload.cascadeTotalEvents > 0) {
    lines.push("", `Related Errors Collapsed (${payload.cascadeTotalEvents} event(s)):`);
    for (const group of payload.cascadeGroups.slice(0, 5)) {
      lines.push(`- ${group.severity} x${group.count} (${formatLineSpan(group)}): ${group.sample}`);
    }
  }
  lines.push("", "Diagnose this issue and propose the minimal code fix.");
  return lines.join("\n");
}

export function formatGitHubIssue(payload: CardPayload, redactionSummary: Record<string, number>): string {
  const headline = payload.diagnosis?.headline ?? payload.trigger.pattern.sample;
  const triggerLine = payload.trigger.pattern.firstLine;
  const snippet = payload.trigger.contextLines
    .filter((l) => l.lineNumber >= triggerLine - 3 && l.lineNumber <= triggerLine + 3)
    .map((l) => `${l.lineNumber}: ${l.text}`)
    .join("\n");
  const lines = [
    `## [${payload.trigger.pattern.severity}] ${headline}`,
    "",
    `- **Root Cause Line:** ${triggerLine}`,
    `- **Privacy Shield:** ${formatRedactionBadgeText(redactionSummary)}`,
    payload.toolHint ? `- **Runtime / Stack:** ${payload.toolHint}` : null,
    "",
    "### Redacted Log Snippet",
    "```text",
    snippet || payload.trigger.pattern.sample,
    "```"
  ].filter((v): v is string => v !== null);
  if (payload.diagnosis?.fixes.length) {
    lines.push("", "### Checklist");
    for (const fix of payload.diagnosis.fixes) {
      lines.push(`- [ ] ${fix.step}${fix.command ? ` (\`${fix.command}\`)` : ""}`);
    }
  }
  return lines.join("\n");
}

export function formatSlackAlert(payload: CardPayload): string {
  const headline = payload.diagnosis?.headline ?? payload.trigger.pattern.sample;
  const topFix = payload.diagnosis?.fixes[0]?.step;
  const lines = [
    `*[${payload.trigger.pattern.severity}] ${headline}*`,
    `Trigger at line ${payload.trigger.pattern.firstLine}${payload.toolHint ? ` (${payload.toolHint})` : ""} · ${payload.cascadeTotalEvents} related error(s) collapsed`,
    `> \`${payload.trigger.pattern.sample}\``
  ];
  if (topFix) lines.push(`*Next step:* ${topFix}`);
  return lines.join("\n");
}

export function formatPostmortemMarkdown(
  payload: CardPayload,
  redactionSummary: Record<string, number>,
  resolutionNote?: string
): string {
  const base = formatCardAsMarkdown(payload, redactionSummary);
  const timelineLines = payload.timeline
    .filter((b) => b.errorCount > 0 || b.warnCount > 0)
    .slice(0, 12)
    .map((b) => `- \`${b.label}\`: ${b.errorCount} error(s), ${b.warnCount} warn(s)${b.isTriggerBucket ? " **(Root Cause)**" : ""}`);
  const extra: string[] = [base];
  if (timelineLines.length > 0) {
    extra.push("## Incident Timeline", ...timelineLines, "");
  }
  extra.push("## Resolution Note", resolutionNote || "_Pending confirmation / follow-up._", "");
  return extra.join("\n");
}

export function downloadMarkdownFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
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
