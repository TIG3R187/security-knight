import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Storage } from "../apps/manager/src/storage.js";
import { SecurityService, publicIp, redact } from "../apps/manager/src/security-service.js";
import { createManager, readConfig } from "../apps/manager/src/server.js";
import { createWorker } from "../apps/manager/src/worker.js";
import { GeminiStoryService } from "../apps/manager/src/gemini-service.js";
import { NotificationDispatcher } from "../apps/manager/src/notifiers/notification-dispatcher.js";
import { EventQueue } from "../apps/agent/src/queue.js";
import { validateManagerUrl } from "../apps/agent/src/manager-client.js";
import { syncGlobalBlacklistOnce } from "../apps/agent/src/blacklist-sync.js";
import { parseAuthLogLine, parseNginxAccessLine, parseSyslogLine } from "../apps/agent/src/parsers.js";
import { startSensors } from "../apps/agent/src/sensors/runtime.js";

function fixture(t) {
  const storage = new Storage(":memory:"); t.after(() => storage.close());
  const server = storage.createServer("Test host");
  return { storage, server, service: new SecurityService({ storage }) };
}
const report = (overrides = {}) => ({ id: randomUUID(), source: "authlog", ip: "203.0.113.42", matchedAt: new Date().toISOString(), rawLine: "sshd: Failed password for root", metadata: { eventCategory: "ssh_failed_password", severity: "high" }, ...overrides });

test("local storage survives restart, hashes keys, and supports rotation and revocation", async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "knight-test-"));
  const filename = path.join(dir, "store.sqlite");
  let storage = new Storage(filename);
  const server = storage.createServer("Persistent");
  new SecurityService({ storage }).ingest(server, [report()]);
  const raw = storage.db.prepare("SELECT key_hash,body FROM servers").get();
  assert.ok(!raw.body.includes(server.apiKey)); assert.notEqual(raw.key_hash, server.apiKey);
  await storage.backup(path.join(dir, "backup.sqlite")); storage.close();
  storage = new Storage(filename); t.after(() => storage.close());
  assert.equal(storage.eventCount(), 1); assert.equal(storage.authenticateAgent(server.apiKey).name, "Persistent");
  const rotated = storage.rotateServer(server.id);
  assert.equal(storage.authenticateAgent(server.apiKey), null); assert.ok(storage.authenticateAgent(rotated.apiKey));
  storage.updateServer(server.id, { enabled: false }); assert.equal(storage.authenticateAgent(rotated.apiKey), null);
  const backup = new Storage(path.join(dir, "backup.sqlite")); assert.equal(backup.eventCount(), 1); backup.close();
});
test("batch validation precedes inserts and replay is idempotent", t => {
  const { storage, server, service } = fixture(t); const first = report();
  assert.throws(() => service.ingest(server, [first, report({ matchedAt: "invalid" })]), /timestamp/);
  assert.equal(storage.eventCount(), 0);
  service.ingest(server, [first]); const replay = service.ingest(server, [first]);
  assert.equal(replay[0].duplicate, true); assert.equal(storage.eventCount(), 1);
});
test("repeated events group, summaries are independent of display limits, and incidents resolve", t => {
  const { service, storage, server } = fixture(t);
  service.ingest(server, Array.from({ length: 6 }, () => report()));
  service.ingest(server, [report({ source: "syslog", ip: null, metadata: { eventCategory: "memory_pressure" } })]);
  const overview = service.overview({ limit: 1 });
  assert.equal(overview.summary.events, 7); assert.equal(overview.summary.incidents, 2); assert.equal(overview.incidents.length, 1);
  const grouped = storage.listIncidents().find(incident => incident.source === "authlog"); assert.equal(grouped.count, 6);
  storage.updateIncident(grouped.id, { status: "resolved" }); assert.equal(service.overview().summary.open, 1);
});
test("HTTP failures do not create block recommendations; SSH threshold and allowlist work", t => {
  const { service, storage, server } = fixture(t);
  service.ingest(server, [report({ source: "nginx", statusCode: 500 }), report({ source: "nginx", statusCode: 404 })]);
  assert.deepEqual(storage.currentProtection(), []);
  service.ingest(server, Array.from({ length: 5 }, () => report()));
  assert.equal(storage.currentProtection()[0].action, "recommend");
  service.protectionAction({ ip: "203.0.113.42", action: "approve" });
  storage.saveSettings({ allowlist: ["203.0.113.42"], mutedSources: [] });
  assert.throws(() => service.protectionAction({ ip: "203.0.113.42", action: "approve" }), /allowlisted/);
  assert.equal(publicIp("127.0.0.1"), false); assert.equal(publicIp("192.168.1.1"), false); assert.equal(publicIp("::1"), false);
});
test("protection feed uses monotonic cursors with no skipped pages or timestamp ties", t => {
  const { storage } = fixture(t);
  for (let i = 1; i <= 5; i++) { storage.addProtection({ ip: `203.0.113.${i}`, updatedAt: "same", action: "recommend" }); }
  const first = storage.protectionUpdates(0, 2); const second = storage.protectionUpdates(first.at(-1).cursor, 2); const third = storage.protectionUpdates(second.at(-1).cursor, 2);
  assert.deepEqual([...first, ...second, ...third].map(entry => entry.ip), [1, 2, 3, 4, 5].map(i => `203.0.113.${i}`));
});
test("raw secrets are redacted, and optional AI failure preserves built-in explanations", async t => {
  const { service, storage, server } = fixture(t);
  service.ingest(server, [report({ rawLine: "GET /?token=private-value&ok=1 Authorization: Bearer secret-value" })]);
  const event = storage.listIncidents()[0]; assert.ok(!event.rawLog.includes("private-value")); assert.ok(!redact("GET /?password=abc").includes("abc"));
  let body;
  const ai = new GeminiStoryService({ apiKey: "local-test-key" }, async (_url, options) => { body = options.body; throw new Error("offline"); });
  assert.equal(await ai.generate(event), event.story); assert.ok(!body.includes(event.rawLog)); assert.ok(!body.includes(event.ip));
});
test("durable worker checkpoints successful channels and retries failed delivery", async t => {
  const { service, storage, server } = fixture(t); service.ingest(server, [report()]);
  const sent = []; let fail = true;
  const worker = createWorker({ storage, storyService: { generate: async event => event.story }, notifier: { status: () => ({ discord: true, telegram: true }), send: async channel => { sent.push(channel); if (channel === "telegram" && fail) { throw new Error("offline"); } } } });
  await worker.tick(); assert.equal(storage.eventCount(), 1); assert.equal(storage.jobStats().pending, 1);
  fail = false; storage.db.prepare("UPDATE jobs SET due_at=0").run(); await worker.tick();
  assert.deepEqual(sent, ["discord", "telegram", "telegram"]); assert.equal(storage.jobStats().done, 1);
});
test("muted sources remain stored without sending notifications", async t => {
  const { service, storage, server } = fixture(t); storage.saveSettings({ allowlist: [], mutedSources: ["authlog"] }); service.ingest(server, [report()]);
  const worker = createWorker({ storage, storyService: { generate: async event => event.story }, notifier: { status: () => ({ discord: true }), send: () => assert.fail("muted delivery") } });
  await worker.tick(); assert.equal(storage.eventCount(), 1); assert.equal(storage.jobStats().done, 1);
});
test("agent spool retains offline events across restart and drains after recovery", async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "knight-spool-")); const filename = path.join(dir, "spool.sqlite");
  let queue = new EventQueue(filename); queue.enqueue(report());
  await assert.rejects(queue.flush({ managerUrl: "http://localhost:4000", apiKey: "test", request: async () => { throw new Error("offline"); } }));
  assert.equal(queue.count(), 1); queue.close(); queue = new EventQueue(filename); t.after(() => queue.close());
  let submitted;
  await queue.flush({ managerUrl: "http://localhost:4000", apiKey: "test", request: async (_url, options) => { submitted = JSON.parse(options.body); return Response.json({ accepted: [] }); } }, { force: true });
  assert.equal(submitted.events.length, 1); assert.equal(queue.count(), 0);
});
test("agent spool bounds disk growth and retains rejected payloads for diagnosis", async t => {
  const queue = new EventQueue(":memory:", 1); t.after(() => queue.close()); queue.enqueue(report()); assert.throws(() => queue.enqueue(report()), /full/);
  await queue.flush({ managerUrl: "http://localhost:4000", apiKey: "test", request: async () => Response.json({}, { status: 400 }) });
  assert.equal(queue.rejectedCount(), 1); assert.equal(queue.count(), 0);
});
test("protection polling caches intelligence without invoking firewall commands", async t => {
  const queue = new EventQueue(":memory:"); t.after(() => queue.close());
  await syncGlobalBlacklistOnce({ queue, managerUrl: "http://localhost:4000", apiKey: "test", request: async () => Response.json({ updates: [{ cursor: 1, ip: "203.0.113.1", action: "approve", expiresAt: new Date(Date.now() + 10000).toISOString() }], nextCursor: 1 }) });
  assert.equal(queue.getState("protectionCursor"), 1); assert.equal(queue.getState("protection").length, 1);
});
test("agents require HTTPS for non-loopback origins", () => {
  assert.throws(() => validateManagerUrl("http://remote.example"), /HTTPS/);
  assert.throws(() => validateManagerUrl("https://user:password@remote.example"), /origin/);
  assert.equal(validateManagerUrl("http://127.0.0.1:4000"), "http://127.0.0.1:4000");
});
test("Discord delivery disables mentions and does not echo provider secrets in errors", async () => {
  let options; let requestedUrl;
  const dispatcher = new NotificationDispatcher({ discordWebhookUrl: "https://discord.com/api/webhooks/123/private_token" }, async (url, request) => { requestedUrl = String(url); options = request; return Response.json({}); });
  await dispatcher.send("discord", { severity: "high", serverName: "@everyone", source: "authlog", story: "test" });
  assert.deepEqual(JSON.parse(options.body).allowed_mentions, { parse: [] }); assert.ok(requestedUrl.includes("wait=true"));
  const invalid = new NotificationDispatcher({ discordWebhookUrl: "https://attacker.example/api/webhooks/1/key" }); await assert.rejects(invalid.send("discord", { severity: "high" }), /Invalid Discord/);
});
test("parsers recognize supported signals; missing sensors expose health", async () => {
  assert.equal(parseNginxAccessLine('203.0.113.5 - - [30/Nov/2026:12:00:00 +0000] "GET / HTTP/1.1" 200 12'), null);
  assert.equal(parseAuthLogLine("Nov 30 12:00:00 host sshd[123]: Failed password for root from 203.0.113.5 port 42122 ssh2").ip, "203.0.113.5");
  assert.equal(parseSyslogLine("Nov 30 12:00:00 host kernel: Out of memory: Killed process 123 (worker)").metadata.severity, "critical");
  const runtime = await startSensors({ sensors: [{ id: "authlog", filePath: "not-a-real-log-file" }], onReport() {}, logger: {} });
  assert.equal(runtime.health()[0].status, "unavailable"); runtime.stop();
});
test("HTTP authentication, secure session, CSRF, key isolation, and legacy routes", async t => {
  const config = readConfig({ MANAGER_ADMIN_KEY: "a".repeat(64), DATABASE_PATH: ":memory:" });
  const manager = createManager(config); const server = manager.app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`; config.publicUrl = base;
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await manager.close(); });
  assert.equal((await fetch(`${base}/api/v1/overview`)).status, 401);
  assert.equal((await fetch(`${base}/api/v1/customer/signup`, { method: "POST" })).status, 404);
  const login = await fetch(`${base}/api/v1/session`, { method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: JSON.stringify({ key: config.adminKey }) });
  assert.equal(login.status, 200); assert.match(login.headers.get("set-cookie"), /HttpOnly/); assert.match(login.headers.get("set-cookie"), /SameSite=Strict/);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  assert.equal((await fetch(`${base}/api/v1/servers`, { method: "POST", headers: { Cookie: cookie, "Content-Type": "application/json" }, body: JSON.stringify({ name: "test" }) })).status, 403);
  const created = await fetch(`${base}/api/v1/servers`, { method: "POST", headers: { Cookie: cookie, Origin: base, "Content-Type": "application/json" }, body: JSON.stringify({ name: '<img src=x onerror="alert(1)">' }) });
  const agent = await created.json(); assert.ok(agent.apiKey);
  const overview = await fetch(`${base}/api/v1/overview`, { headers: { Cookie: cookie } }); assert.match(overview.headers.get("content-security-policy"), /script-src 'self'/);
  assert.ok(!(await overview.text()).includes(agent.apiKey));
  assert.equal((await fetch(`${base}/api/v1/overview`, { headers: { "x-api-key": agent.apiKey } })).status, 401);
  const accepted = await fetch(`${base}/api/v1/logs`, { method: "POST", headers: { "x-api-key": agent.apiKey, "Content-Type": "application/json" }, body: JSON.stringify({ events: [report()] }) }); assert.equal(accepted.status, 202);
  const heartbeat = await fetch(`${base}/api/v1/agent/heartbeat`, { method: "POST", headers: { "x-api-key": agent.apiKey, "Content-Type": "application/json" }, body: JSON.stringify({ sensors: [{ id: "authlog", status: "unavailable" }], queueDepth: 0 }) }); assert.equal(heartbeat.status, 200);
  assert.equal(manager.storage.getServer(agent.id).sensors[0].status, "unavailable");
  await fetch(`${base}/api/v1/session`, { method: "DELETE", headers: { Cookie: cookie, Origin: base } }); assert.equal((await fetch(`${base}/api/v1/overview`, { headers: { Cookie: cookie } })).status, 401);
});
test("weak operator configuration fails closed", () => {
  assert.throws(() => readConfig({}), /MANAGER_ADMIN_KEY/);
  assert.throws(() => readConfig({ MANAGER_ADMIN_KEY: "change-me" }), /MANAGER_ADMIN_KEY/);
});
test("dashboard has no HTML interpolation sink or browser credential persistence", async () => {
  const source = await readFile(new URL("../apps/dashboard/app.js", import.meta.url), "utf8");
  assert.ok(!/innerHTML|localStorage|sessionStorage/.test(source));
});
test("Pages artifact has only static relative assets and no credentials or server code", async () => {
  const html = await readFile(new URL("../apps/demo/index.html", import.meta.url), "utf8"); assert.ok(!/(?:src|href)="\/(?!\/)/.test(html));
  const files = await readdir(new URL("../apps/demo/", import.meta.url)); assert.ok(!files.includes(".env"));
  const source = await readFile(new URL("../apps/demo/app.js", import.meta.url), "utf8"); assert.ok(!/\bfetch\(/.test(source));
});
