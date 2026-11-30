import { access } from "node:fs/promises";
import { constants } from "node:fs";
import TailPackage from "tail";

const { Tail } = TailPackage;
export async function startSensors({ sensors, onReport, logger = console }) {
  const watchers = new Map();
  const health = new Map(sensors.map(sensor => [sensor.id, { id: sensor.id, status: "waiting", error: "" }]));
  let stopped = false;
  let checking = false;
  async function check() {
    if (stopped || checking) { return; }
    checking = true;
    try {
      for (const sensor of sensors) {
        if (watchers.has(sensor.id)) { continue; }
        try {
          await access(sensor.filePath, constants.R_OK);
          if (stopped) { return; }
          const tail = new Tail(sensor.filePath, { follow: true, fromBeginning: false });
          tail.on("line", line => {
            try { const report = sensor.parseLine(line); if (report) { onReport(report, sensor); health.set(sensor.id, { id: sensor.id, status: "watching", error: "" }); } }
            catch { logger.error?.(`[agent] ${sensor.id} event could not be parsed or queued`); health.set(sensor.id, { id: sensor.id, status: "error", error: "Parser or spool error; inspect local logs" }); }
          });
          tail.on("error", () => {
            tail.unwatch(); watchers.delete(sensor.id);
            health.set(sensor.id, { id: sensor.id, status: "error", error: "Log watch failed; retrying" });
          });
          watchers.set(sensor.id, tail);
          health.set(sensor.id, { id: sensor.id, status: "watching", error: "" });
          logger.log?.(`[agent] watching ${sensor.id}`);
        } catch {
          health.set(sensor.id, { id: sensor.id, status: "unavailable", error: "Log missing or unreadable; check path and permissions" });
          logger.warn?.(`[agent] ${sensor.id} log unavailable; retrying in 30 seconds`);
        }
      }
    } finally { checking = false; }
  }
  await check();
  const timer = setInterval(check, 30000); timer.unref();
  return { health: () => [...health.values()], stop() { stopped = true; clearInterval(timer); for (const tail of watchers.values()) { tail.unwatch(); } } };
}
