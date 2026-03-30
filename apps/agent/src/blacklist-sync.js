import { access, readFile, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { fetchGlobalBlacklistUpdates } from "./manager-client.js";

async function readCursor(cursorFile) {
  try {
    await access(cursorFile);
    const raw = await readFile(cursorFile, "utf8");
    return JSON.parse(raw).since;
  } catch {
    return null;
  }
}

async function writeCursor(cursorFile, since) {
  await writeFile(cursorFile, JSON.stringify({ since }, null, 2));
}

async function applyLocalBlock(scriptPath, entry) {
  if (!scriptPath) {
    console.log(`[sync] add ${entry.ip} to local firewall`);
    return;
  }

  await new Promise((resolve, reject) => {
    const child = spawn(scriptPath, [entry.ip, JSON.stringify(entry)], {
      stdio: "inherit"
    });

    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`Local block script failed for ${entry.ip} with exit code ${code}`));
    });

    child.on("error", reject);
  });
}

export async function syncGlobalBlacklistOnce(config) {
  const since = await readCursor(config.cursorFile);
  const result = await fetchGlobalBlacklistUpdates({
    managerUrl: config.managerUrl,
    apiKey: config.apiKey,
    since,
    limit: config.limit,
    userAgent: config.userAgent
  });

  if (!result.updates.length) {
    return {
      applied: 0,
      latestCursor: since,
      scope: result.scope || "none"
    };
  }

  for (const entry of result.updates) {
    await applyLocalBlock(config.localBlockScript, entry);
  }

  const latestCursor = result.updates.reduce((latest, entry) => {
    if (!latest) {
      return entry.updatedAt;
    }

    return latest > entry.updatedAt ? latest : entry.updatedAt;
  }, since);

  await writeCursor(config.cursorFile, latestCursor);

  return {
    applied: result.updates.length,
    latestCursor,
    scope: result.scope || "none"
  };
}

export function startGlobalBlacklistPolling(config) {
  const run = async () => {
    try {
      const result = await syncGlobalBlacklistOnce(config);

      if (result.applied > 0) {
        console.log(`[sync] applied ${result.applied} protection updates (${result.scope})`);
      }
    } catch (error) {
      console.error("[sync] failed to fetch global blacklist updates", error);
    }
  };

  run();

  const timer = setInterval(run, config.intervalMs);
  timer.unref?.();
  return timer;
}
