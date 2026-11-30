import { managerRequest } from "./manager-client.js";

// Intelligence is cached for inspection. The unprivileged agent never changes a firewall.
export async function syncGlobalBlacklistOnce(config) {
  const cursor = config.queue.getState("protectionCursor") || 0;
  const result = await managerRequest(config, `/api/v1/protection/updates?cursor=${cursor}&limit=100`);
  const entries = new Map((config.queue.getState("protection") || []).map(entry => [entry.ip, entry]));
  for (const entry of result.updates) { entries.set(entry.ip, entry); }
  config.queue.saveState("protection", [...entries.values()].filter(entry => entry.action !== "revoke" && Date.parse(entry.expiresAt) > Date.now()));
  config.queue.saveState("protectionCursor", result.nextCursor);
  return { received: result.updates.length, cursor: result.nextCursor };
}
