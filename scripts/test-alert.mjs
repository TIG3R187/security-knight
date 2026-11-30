import "dotenv/config";
import { randomUUID } from "node:crypto";
import { managerRequest } from "../apps/agent/src/manager-client.js";
if (!process.env.AGENT_API_KEY) { throw new Error("Set AGENT_API_KEY to a provisioned server key in your local .env first"); }
await managerRequest({ managerUrl: process.env.MANAGER_URL || "http://localhost:4000", apiKey: process.env.AGENT_API_KEY }, "/api/v1/logs", {
  events: [{ id: randomUUID(), source: "syslog", rawLine: "Security Knight operator-requested test: disk full simulation (no disk change)",
    matchedAt: new Date().toISOString(), metadata: { eventCategory: "connection_test", severity: "info" } }]
});
console.log("Test accepted. Open your dashboard; configured notifications will follow from the worker.");
