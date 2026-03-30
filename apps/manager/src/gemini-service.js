import { GoogleGenAI } from "@google/genai";

function describeReport(report) {
  switch (report.source) {
    case "fail2ban":
      return `Fail2Ban blocked ${report.ip} in jail ${report.metadata?.jail || "unknown"}`;
    case "nginx":
      return `${report.ip} generated HTTP ${report.statusCode} responses against ${report.metadata?.path || "the server"}`;
    case "authlog":
      return `SSH authentication activity from ${report.ip}${report.metadata?.username ? ` targeting ${report.metadata.username}` : ""}`;
    case "syslog":
      return `${report.metadata?.program || "system"} reported ${report.metadata?.eventCategory || "a system anomaly"}`;
    default:
      return report.rawLine;
  }
}

function buildRawAlert(report) {
  return report.rawLine;
}

function fallbackStory({ client, report, blacklist }) {
  const reason = describeReport(report);

  if (report.ip && blacklist) {
    const scope = blacklist.globalThreat ? "across multiple clients" : "on a single client";
    return `${client.name} reported suspicious activity from ${report.ip}; ${reason}. The address is now being tracked ${scope}, so the team can decide whether to promote it to the shared blocklist.`;
  }

  return `${client.name} reported a ${report.metadata?.severity || "notable"} ${report.source} alert; ${reason}. This looks like a host or service issue that should be investigated even though it is not part of the shared bad-IP blacklist.`;
}

export class GeminiStoryService {
  constructor({ apiKey, model }) {
    this.model = model;
    this.client = apiKey ? new GoogleGenAI({ apiKey }) : null;
  }

  async generate({ client, report, blacklist }) {
    if (!client.features?.aiStories) {
      return buildRawAlert(report);
    }

    if (!this.client) {
      return fallbackStory({ client, report, blacklist });
    }

    const prompt = [
      "You are Security Knight, an incident narrator for infrastructure operators.",
      "Write exactly two sentences in plain English.",
      "Sentence 1: summarize the suspicious event without jargon overload.",
      "Sentence 2: explain the operational significance for the SOC or server owner.",
      "Do not use bullet points, markdown, or hype.",
      `Client: ${client.name}`,
      `Source: ${report.source}`,
      `IP: ${report.ip ?? "n/a"}`,
      `Status code: ${report.statusCode ?? "n/a"}`,
      `Matched at: ${report.matchedAt}`,
      `Metadata: ${JSON.stringify(report.metadata ?? {})}`,
      `Global threat: ${blacklist?.globalThreat ?? "n/a"}`,
      `Distinct client count: ${blacklist?.distinctClientCount ?? "n/a"}`,
      `Occurrence count: ${blacklist?.occurrenceCount ?? "n/a"}`,
      `Raw log: ${report.rawLine}`
    ].join("\n");

    const response = await this.client.models.generateContent({
      model: this.model,
      contents: prompt
    });

    const text = response.text?.trim();
    return text || fallbackStory({ client, report, blacklist });
  }
}
