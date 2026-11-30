import "dotenv/config";
import { managerRequest, validateManagerUrl } from "./manager-client.js";
import { EventQueue } from "./queue.js";
import { syncGlobalBlacklistOnce } from "./blacklist-sync.js";
import { buildSensorRuntimeConfig } from "./sensors/registry.js";
import { startSensors } from "./sensors/runtime.js";

async function main() {
  if (!process.env.AGENT_API_KEY || process.env.AGENT_API_KEY === "sk-dev-key") { throw new Error("Set the unique AGENT_API_KEY from your operator dashboard"); }
  const config = { managerUrl: validateManagerUrl(process.env.MANAGER_URL || "http://localhost:4000"), apiKey: process.env.AGENT_API_KEY,
    queue: new EventQueue(process.env.AGENT_QUEUE_PATH || "data/agent-spool.sqlite") };
  const { sensors, unknownSensorIds } = buildSensorRuntimeConfig(process.env);
  if (unknownSensorIds.length) { throw new Error(`Unknown sensors: ${unknownSensorIds.join(", ")}`); }
  const runtime = await startSensors({ sensors, onReport: report => config.queue.enqueue(report) });
  let cycleRunning = false;
  let active;
  let stopping = false;
  let lastHeartbeat = 0;
  async function cycle() {
    if (cycleRunning || stopping) { return; }
    cycleRunning = true;
    try {
      await config.queue.flush(config).catch(error => console.error(`[agent] reports retained locally: ${error.message}`));
      if (Date.now() - lastHeartbeat >= 30000) {
        await managerRequest(config, "/api/v1/agent/heartbeat", { version: "1.0.0", sensors: [...runtime.health(), { id: "spool", status: config.queue.rejectedCount() ? "rejected_reports" : "ready", error: `${config.queue.rejectedCount()} rejected reports` }], queueDepth: config.queue.count() });
        await syncGlobalBlacklistOnce(config);
        lastHeartbeat = Date.now();
      }
    } catch (error) { console.error(`[agent] manager unavailable: ${error.message}`); }
    finally { cycleRunning = false; }
  }
  active = cycle();
  const timer = setInterval(() => { if (!cycleRunning && !stopping) { active = cycle(); } }, 2000);
  async function stop() { stopping = true; clearInterval(timer); runtime.stop(); await active; config.queue.close(); }
  process.once("SIGINT", stop); process.once("SIGTERM", stop);
}
main().catch(error => { console.error(`[agent] ${error.message}`); process.exitCode = 1; });
