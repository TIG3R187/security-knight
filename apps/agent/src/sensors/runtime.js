import { access } from "node:fs/promises";
import TailPackage from "tail";

const { Tail } = TailPackage;

async function canReadFile(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function startSensors({ sensors, onReport, logger = console }) {
  const watchers = [];

  for (const sensor of sensors) {
    const readable = await canReadFile(sensor.filePath);

    if (!readable) {
      logger.warn?.(
        `[agent] sensor ${sensor.id} skipped; log file is missing or unreadable at ${sensor.filePath}`
      );
      continue;
    }

    const tail = new Tail(sensor.filePath, {
      follow: true,
      fromBeginning: false
    });

    tail.on("line", async (line) => {
      const report = sensor.parseLine(line);

      if (!report) {
        return;
      }

      try {
        await onReport(report, sensor);
      } catch (error) {
        logger.error?.(
          `[agent] failed to deliver ${sensor.id} event from ${sensor.filePath}`,
          error
        );
      }
    });

    tail.on("error", (error) => {
      logger.error?.(`[agent] tail error on ${sensor.filePath}`, error);
    });

    logger.log?.(`[agent] watching ${sensor.id} at ${sensor.filePath}`);
    watchers.push(tail);
  }

  return watchers;
}
