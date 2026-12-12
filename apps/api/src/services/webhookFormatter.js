import { scrub } from "@crashcard/core";

const DISCORD_COLORS = {
  FATAL: 15674436,
  ERROR: 16347926,
  WARN: 16096011
};

function clean(value, maxLen = 280) {
  return scrub(String(value || "")).text.slice(0, maxLen);
}

export function formatWebhookPayload(channelType, { projectName, rule, incident, isTest = false, appBaseUrl = "" }) {
  const safeProject = clean(projectName || "Project", 80);
  const safeRule = clean(rule.name || "Alert Rule", 100);
  const safeTitle = clean(incident.title || "Incident triggered", 200);
  const safeSnippet = clean(incident.snippet || incident.title || "", 360);
  const severity = incident.severity || "ERROR";
  const count = Number(incident.count || 1);
  const baseUrl = String(appBaseUrl || "").split(",")[0].trim().replace(/\/+$/, "");
  const incidentUrl = baseUrl && incident.id ? `${baseUrl}/incidents/${incident.id}` : "";
  const summaryText = `${isTest ? "[TEST] " : ""}[${severity}] ${safeProject}: ${safeTitle} (${count}x)`;

  if (channelType === "slack") {
    const blocks = [
      {
        type: "header",
        text: { type: "plain_text", text: `${isTest ? "[TEST] " : ""}CrashCard ${severity} Alert` }
      },
      {
        type: "section",
        fields: [
          { type: "mrkdwn", text: `*Project:*\n${safeProject}` },
          { type: "mrkdwn", text: `*Rule:*\n${safeRule}` },
          { type: "mrkdwn", text: `*Severity:*\n${severity}` },
          { type: "mrkdwn", text: `*Occurrences:*\n${count}` }
        ]
      },
      {
        type: "section",
        text: { type: "mrkdwn", text: `*Root Cause:*\n\`\`\`${safeSnippet}\`\`\`` }
      }
    ];
    if (incidentUrl) {
      blocks.push({ type: "context", elements: [{ type: "mrkdwn", text: `<${incidentUrl}|Open in Error Inbox>` }] });
    }
    return { summaryText, body: { text: summaryText, blocks } };
  }

  if (channelType === "discord") {
    return {
      summaryText,
      body: {
        embeds: [
          {
            title: `${isTest ? "[TEST] " : ""}[${severity}] ${safeTitle}`,
            description: `\`\`\`\n${safeSnippet}\n\`\`\``,
            color: DISCORD_COLORS[severity] || DISCORD_COLORS.ERROR,
            url: incidentUrl || undefined,
            fields: [
              { name: "Project", value: safeProject, inline: true },
              { name: "Rule", value: safeRule, inline: true },
              { name: "Occurrences", value: String(count), inline: true }
            ],
            timestamp: new Date().toISOString()
          }
        ]
      }
    };
  }

  return {
    summaryText,
    body: {
      event: "incident.alert",
      isTest,
      project: safeProject,
      rule: { id: rule.id, name: safeRule },
      incident: {
        id: incident.id || null,
        title: safeTitle,
        severity,
        occurrences: count,
        snippet: safeSnippet,
        url: incidentUrl || null
      },
      triggeredAt: new Date().toISOString()
    }
  };
}
