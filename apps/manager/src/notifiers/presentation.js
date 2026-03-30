export function titleCase(value) {
  return String(value || "")
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function getAlertTitle(clientRecord) {
  return clientRecord.features?.aiStories
    ? "Security Knight Threat Story"
    : "Security Knight Raw Alert";
}

export function getEventLabel(threatEvent) {
  if (threatEvent.source === "nginx") {
    return `HTTP ${threatEvent.statusCode ?? "error"}`;
  }

  if (threatEvent.source === "fail2ban") {
    return `Fail2Ban ${titleCase(threatEvent.metadata?.eventCategory || "ban")}`;
  }

  if (threatEvent.source === "authlog") {
    return titleCase(threatEvent.metadata?.eventCategory || "ssh_activity");
  }

  return titleCase(threatEvent.metadata?.eventCategory || "system_alert");
}

export function getEmbedColor(threatEvent, blacklist) {
  if (blacklist?.globalThreat) {
    return 0xd97706;
  }

  switch (threatEvent.metadata?.severity) {
    case "critical":
      return 0xb91c1c;
    case "high":
      return 0xdc2626;
    case "medium":
      return 0xea580c;
    default:
      return 0x2563eb;
  }
}

export function getThreatFacts(clientRecord, threatEvent, blacklist) {
  const facts = [
    ["Client", clientRecord.name],
    ["Source", threatEvent.source],
    ["Event", getEventLabel(threatEvent)]
  ];

  if (threatEvent.ip) {
    facts.push(["IP", threatEvent.ip]);
    facts.push([
      "Fleet Scope",
      blacklist?.globalThreat
        ? `Global threat across ${blacklist.distinctClientCount} clients`
        : "Observed on one client"
    ]);

    return facts;
  }

  facts.push(["Severity", titleCase(threatEvent.metadata?.severity || "medium")]);
  return facts;
}

export function buildPlainTextAlert({ clientRecord, threatEvent, blacklist }) {
  const facts = getThreatFacts(clientRecord, threatEvent, blacklist);
  const lines = [getAlertTitle(clientRecord), "", threatEvent.story, ""];

  for (const [label, value] of facts) {
    lines.push(`${label}: ${value}`);
  }

  return lines.join("\n");
}
