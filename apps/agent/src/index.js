import "dotenv/config";
import { startGlobalBlacklistPolling } from "./blacklist-sync.js";
import { sendThreatReport } from "./manager-client.js";
import { buildSensorRuntimeConfig } from "./sensors/registry.js";
import { startSensors } from "./sensors/runtime.js";

const config = {
  managerUrl: process.env.MANAGER_URL || "http://localhost:4000",
  apiKey: process.env.AGENT_API_KEY || "sk-dev-key",
  cursorFile:
    process.env.GLOBAL_BLACKLIST_CURSOR_FILE || ".security-knight-global-blacklist.json",
  intervalMs: Number.parseInt(process.env.GLOBAL_BLACKLIST_POLL_INTERVAL_MS || "60000", 10),
  localBlockScript: process.env.LOCAL_BLOCK_SCRIPT || "",
  syncLimit: Number.parseInt(process.env.GLOBAL_BLACKLIST_SYNC_LIMIT || "100", 10),
  userAgent: process.env.AGENT_USER_AGENT || "SecurityKnightAgent/0.1"
};

async function handleEvent(report) {
  const response = await sendThreatReport({
    managerUrl: config.managerUrl,
    apiKey: config.apiKey,
    report,
    userAgent: config.userAgent
  });

  const globalState =
    typeof response.blacklist?.globalThreat === "boolean"
      ? String(response.blacklist.globalThreat)
      : "n/a";

  console.log(`[agent] reported ${report.source} event; ip=${report.ip || "n/a"}; global=${globalState}`);
}

async function main() {
  const { sensors, unknownSensorIds } = buildSensorRuntimeConfig(process.env);

  if (unknownSensorIds.length > 0) {
    console.warn(`[agent] ignoring unknown sensors: ${unknownSensorIds.join(", ")}`);
  }

  await startSensors({
    sensors,
    onReport: handleEvent,
    logger: console
  });

  startGlobalBlacklistPolling({
    managerUrl: config.managerUrl,
    apiKey: config.apiKey,
    cursorFile: config.cursorFile,
    intervalMs: config.intervalMs,
    limit: config.syncLimit,
    localBlockScript: config.localBlockScript,
    userAgent: config.userAgent
  });
}

main().catch((error) => {
  console.error("[agent] failed to start", error);
  process.exitCode = 1;
});
