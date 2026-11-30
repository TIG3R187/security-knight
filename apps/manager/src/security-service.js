import { isIP } from "node:net";
import { createHash } from "node:crypto";
import { nowIso } from "./storage.js";

export function httpError(statusCode, message) { return Object.assign(new Error(message), { statusCode }); }
export function cleanText(value, max = 500) {
  return String(value || "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, max);
}
export function redact(value) {
  return cleanText(value, 8000)
    .replace(/([?&](?:token|key|password|secret|authorization|access_token)=)[^&\s"]+/gi, "$1[redacted]")
    .replace(/(Bearer\s+)\S+/gi, "$1[redacted]")
    .replace(/((?:password|secret|api[_-]?key|authorization)[=:]\s*)\S+/gi, "$1[redacted]");
}
export function publicIp(ip) {
  if (!isIP(ip)) { return false; }
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127));
  }
  return !/^(::|fc|fd|fe[89ab]|ff)/i.test(ip);
}
export function explain(event) {
  if (event.source === "syslog") { return `${event.serverName}: ${event.category.replaceAll("_", " ")}. Check host logs and service health; this is an operational alert.`; }
  if (event.source === "nginx" && event.statusCode >= 500) { return `${event.serverName} returned HTTP ${event.statusCode}. Investigate the application or upstream service; a server error alone does not identify an attacker.`; }
  if (event.source === "fail2ban") { return `Fail2Ban reported a ban for ${event.ip} on ${event.serverName}. Review the evidence before approving an additional firewall rule.`; }
  return `${event.serverName} recorded ${event.category.replaceAll("_", " ")}${event.ip ? ` from ${event.ip}` : ""}. Repeated attempts are grouped here for investigation.`;
}
export class SecurityService {
  constructor({ storage }) { this.storage = storage; }
  normalizeReport(server, report) {
    if (!report || !["nginx", "authlog", "fail2ban", "syslog"].includes(report.source)) { throw httpError(400, "Unsupported event source"); }
    if (!/^[a-zA-Z0-9_-]{16,100}$/.test(report.id || "")) { throw httpError(400, "A unique event id of 16–100 characters is required"); }
    if (!report.rawLine || typeof report.rawLine !== "string" || report.rawLine.length > 8000) { throw httpError(400, "rawLine must contain 1–8000 characters"); }
    if ((report.ip && !isIP(report.ip)) || (!report.ip && report.source !== "syslog")) { throw httpError(400, "A valid IP is required for this source"); }
    const timestamp = report.matchedAt ? Date.parse(report.matchedAt) : Date.now();
    if (!Number.isFinite(timestamp) || timestamp > Date.now() + 300000 || timestamp < Date.now() - 31 * 86400000) { throw httpError(400, "Event timestamp is outside the accepted 31-day window"); }
    const statusCode = report.statusCode == null ? null : Number(report.statusCode);
    if (report.source === "nginx" && (!Number.isInteger(statusCode) || statusCode < 400 || statusCode > 599)) { throw httpError(400, "Expected an HTTP error status from 400 to 599"); }
    const metadata = report.metadata && typeof report.metadata === "object" ? report.metadata : {};
    const category = cleanText(metadata.eventCategory || report.source, 80).replace(/[^a-zA-Z0-9_-]/g, "_");
    const receivedAt = nowIso();
    const groupKey = createHash("sha256").update([server.id, report.source, report.ip || "host", category, statusCode || "", Math.floor(Date.now() / 300000)].join(":")).digest("hex");
    const event = { id: createHash("sha256").update(`${server.id}:${report.id}`).digest("hex"), serverId: server.id,
      serverName: server.name, source: report.source, ip: report.ip || null, statusCode, category,
      severity: ["critical", "high", "medium", "info"].includes(metadata.severity) ? metadata.severity : "medium",
      rawLog: redact(report.rawLine), matchedAt: new Date(timestamp).toISOString(), receivedAt, groupKey };
    event.story = explain(event);
    return event;
  }
  ingest(server, reports) {
    if (!Array.isArray(reports) || !reports.length || reports.length > 50) { throw httpError(400, "Send 1–50 events per batch"); }
    const events = reports.map(report => this.normalizeReport(server, report));
    const settings = this.storage.getSettings();
    return events.map(event => {
      const result = this.storage.acceptEvent(event);
      if (!result.duplicate && event.ip && publicIp(event.ip) && !settings.allowlist.includes(event.ip) &&
        (event.source === "fail2ban" || (event.source === "authlog" && result.incident.count >= 5))) {
        const current = this.storage.currentProtection().find(entry => entry.ip === event.ip);
        if (!current || current.action === "revoke" || Date.parse(current.expiresAt) <= Date.now()) {
          this.storage.addProtection({ ip: event.ip, action: "recommend", reason: `${event.category}; review required`, expiresAt: new Date(Date.now() + 3600000).toISOString(), updatedAt: nowIso() });
        }
      }
      return { id: event.id, duplicate: result.duplicate };
    });
  }
  overview({ source = "", status = "", search = "", limit = 50 } = {}) {
    return { ...this.storage.queryIncidents({ source, status, search, limit }),
      servers: this.storage.listServers().map(server => ({ ...server, status: !server.enabled ? "disabled" : !server.lastSeenAt ? "waiting" : Date.now() - Date.parse(server.lastSeenAt) < 180000 ? "online" : "offline" })),
      jobs: this.storage.jobStats(), settings: this.storage.getSettings(),
      protection: this.storage.currentProtection().map(entry => ({ ...entry, expired: Date.parse(entry.expiresAt) <= Date.now() })) };
  }
  protectionAction({ ip, action, durationMinutes = 60 }) {
    if (!publicIp(ip) || !["approve", "revoke"].includes(action)) { throw httpError(400, "Expected a public IP and approve or revoke action"); }
    if (action === "approve" && this.storage.getSettings().allowlist.includes(ip)) { throw httpError(400, "This IP is allowlisted"); }
    if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 1440) { throw httpError(400, "Duration must be 1–1440 minutes"); }
    return this.storage.addProtection({ ip, action, reason: "Reviewed by operator", expiresAt: new Date(Date.now() + durationMinutes * 60000).toISOString(), updatedAt: nowIso() });
  }
}
