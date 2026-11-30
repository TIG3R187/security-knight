import "dotenv/config";
import express from "express";
import { randomBytes, timingSafeEqual, createHash } from "node:crypto";
import { isIP } from "node:net";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { createStorage, nowIso } from "./storage.js";
import { SecurityService, cleanText, httpError } from "./security-service.js";
import { NotificationDispatcher } from "./notifiers/notification-dispatcher.js";
import { GeminiStoryService } from "./gemini-service.js";
import { createWorker } from "./worker.js";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const digest = value => createHash("sha256").update(String(value || "")).digest();
const safeEqual = (a, b) => timingSafeEqual(digest(a), digest(b));
const integer = (value, fallback, min, max) => { const n = value == null ? fallback : Number(value); if (!Number.isInteger(n) || n < min || n > max) { throw httpError(400, "Invalid numeric parameter"); } return n; };

export function readConfig(env = process.env) {
  const config = { adminKey: env.MANAGER_ADMIN_KEY || "", host: env.HOST || "127.0.0.1", port: Number(env.PORT || 4000),
    databasePath: env.DATABASE_PATH || "data/security-knight.sqlite", publicUrl: env.MANAGER_BASE_URL || "http://localhost:4000",
    discordWebhookUrl: env.DISCORD_WEBHOOK_URL || "", telegramBotToken: env.TELEGRAM_BOT_TOKEN || "", telegramChatId: env.TELEGRAM_CHAT_ID || "",
    geminiApiKey: env.GEMINI_API_KEY || "", geminiModel: env.GEMINI_MODEL || "gemini-2.5-flash",
    trustProxyHops: integer(env.TRUST_PROXY_HOPS, 0, 0, 5), retentionDays: integer(env.RETENTION_DAYS, 30, 1, 365) };
  if (config.adminKey.length < 32 || /^(change-me|sk-dev-key)/.test(config.adminKey)) { throw new Error("Set a unique MANAGER_ADMIN_KEY of at least 32 characters; run npm run setup first."); }
  const url = new URL(config.publicUrl);
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) { throw new Error("MANAGER_BASE_URL must be an HTTP(S) origin without a path or credentials"); }
  config.publicUrl = url.origin;
  config.secureCookie = url.protocol === "https:";
  return config;
}

export function createManager(config, { storage = createStorage(config), request = fetch } = {}) {
  const app = express();
  const service = new SecurityService({ storage });
  const notifier = new NotificationDispatcher(config, request);
  const worker = createWorker({ storage, notifier, storyService: new GeminiStoryService({ apiKey: config.geminiApiKey, model: config.geminiModel }, request) });
  const sessions = new Map();
  const rates = new Map();
  app.disable("x-powered-by");
  if (config.trustProxyHops) { app.set("trust proxy", config.trustProxyHops); }
  app.use((req, res, next) => {
    res.set({ "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY", "Cache-Control": "no-store" });
    if (config.secureCookie) { res.set("Strict-Transport-Security", "max-age=31536000"); }
    next();
  });
  app.use(express.json({ limit: "512kb", strict: true }));
  function rate(key, max) {
    const now = Date.now();
    if (rates.size > 10000) { for (const [k, v] of rates) { if (v.until < now) { rates.delete(k); } } }
    const state = rates.get(key) || { count: 0, until: now + 60000 };
    if (state.until < now) { state.count = 0; state.until = now + 60000; }
    state.count++; rates.set(key, state);
    if (state.count > max || rates.size > 20000) { throw httpError(429, "Too many requests; retry in a minute"); }
  }
  const cookieName = "sk_session";
  function sessionId(req) { return String(req.headers.cookie || "").split(";").map(v => v.trim()).find(v => v.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1) || ""; }
  function admin(req, _res, next) {
    rate(`admin:${req.ip}`, 180);
    const header = req.get("x-manager-admin-key");
    if (header && safeEqual(header, config.adminKey)) { next(); return; }
    const id = sessionId(req);
    if (!id || (sessions.get(id) || 0) <= Date.now()) { sessions.delete(id); throw httpError(401, "Sign in with your operator key"); }
    if (!["GET", "HEAD"].includes(req.method) && req.get("origin") !== config.publicUrl) { throw httpError(403, "Request origin does not match MANAGER_BASE_URL"); }
    next();
  }
  function agent(req, _res, next) {
    rate(`agent-ip:${req.ip}`, 300);
    const key = req.get("x-api-key") || "";
    const server = key ? storage.authenticateAgent(key) : null;
    if (!server) { throw httpError(401, "Invalid or disabled agent key"); }
    rate(`agent:${server.id}`, 180);
    req.agent = server; next();
  }
  app.get("/healthz", (_req, res) => res.json({ ok: true }));
  app.post("/api/v1/session", (req, res) => {
    rate(`login:${req.ip}`, 10);
    if (req.get("origin") && req.get("origin") !== config.publicUrl) { throw httpError(403, "Invalid origin"); }
    if (!safeEqual(req.body?.key, config.adminKey)) { throw httpError(401, "Invalid operator key"); }
    for (const [id, until] of sessions) { if (until <= Date.now()) { sessions.delete(id); } }
    if (sessions.size >= 100) { throw httpError(429, "Session limit reached"); }
    const id = randomBytes(32).toString("hex"); sessions.set(id, Date.now() + 8 * 3600000);
    res.cookie(cookieName, id, { httpOnly: true, sameSite: "strict", secure: config.secureCookie, maxAge: 8 * 3600000, path: "/" }).json({ ok: true });
  });
  app.delete("/api/v1/session", admin, (req, res) => { sessions.delete(sessionId(req)); res.clearCookie(cookieName, { path: "/", httpOnly: true, sameSite: "strict", secure: config.secureCookie }).json({ ok: true }); });
  app.get("/api/v1/overview", admin, (req, res) => res.json({ ...service.overview({ source: cleanText(req.query.source, 20), status: cleanText(req.query.status, 20), search: cleanText(req.query.search, 100), limit: integer(req.query.limit, 50, 1, 200) }), integrations: notifier.status(), managerUrl: config.publicUrl }));
  app.post("/api/v1/servers", admin, (req, res) => {
    const name = cleanText(req.body?.name, 80).trim();
    if (!name) { throw httpError(400, "Server name is required"); }
    res.status(201).json(storage.createServer(name));
  });
  app.patch("/api/v1/servers/:id", admin, (req, res) => {
    if (typeof req.body?.enabled !== "boolean") { throw httpError(400, "enabled must be a boolean"); }
    const result = storage.updateServer(req.params.id, { enabled: req.body.enabled });
    if (!result) { throw httpError(404, "Server not found"); } res.json(result);
  });
  app.post("/api/v1/servers/:id/rotate-key", admin, (req, res) => { const result = storage.rotateServer(req.params.id); if (!result) { throw httpError(404, "Server not found"); } res.json(result); });
  app.delete("/api/v1/servers/:id", admin, (req, res) => { if (!storage.deleteServer(req.params.id)) { throw httpError(404, "Server not found"); } res.json({ ok: true }); });
  app.patch("/api/v1/incidents/:id", admin, (req, res) => {
    if (!["open", "acknowledged", "resolved"].includes(req.body?.status)) { throw httpError(400, "Invalid incident status"); }
    const result = storage.updateIncident(req.params.id, { status: req.body.status });
    if (!result) { throw httpError(404, "Incident not found"); } res.json(result);
  });
  app.patch("/api/v1/settings", admin, (req, res) => {
    const { allowlist, mutedSources } = req.body || {};
    if (!Array.isArray(allowlist) || allowlist.length > 100 || allowlist.some(ip => !isIP(ip)) || !Array.isArray(mutedSources) || mutedSources.some(source => !["nginx", "authlog", "fail2ban", "syslog"].includes(source))) { throw httpError(400, "Expected up to 100 allowlisted IPs and valid muted sources"); }
    for (const ip of allowlist) { storage.addProtection({ ip, action: "revoke", reason: "Allowlisted by operator", updatedAt: nowIso(), expiresAt: nowIso() }); }
    res.json(storage.saveSettings({ allowlist: [...new Set(allowlist)], mutedSources: [...new Set(mutedSources)] }));
  });
  app.post("/api/v1/protection", admin, (req, res) => res.json(service.protectionAction(req.body || {})));
  app.post("/api/v1/jobs/retry", admin, (_req, res) => res.json({ retried: storage.retryJobs() }));
  app.post("/api/v1/integrations/:channel/test", admin, async (req, res) => {
    rate(`integration:${req.ip}`, 5);
    if (!notifier.status()[req.params.channel]) { throw httpError(400, "Configure this integration in .env and restart the manager first"); }
    try { res.json(await notifier.send(req.params.channel, { severity: "info", source: "connection_test", serverName: "Your local manager", story: "Connection verified. Security Knight can deliver alerts here.", matchedAt: nowIso() })); }
    catch { throw httpError(502, "Delivery failed. Check the webhook, bot token, destination, and permissions in your local .env."); }
  });
  app.post("/api/v1/agent/heartbeat", agent, (req, res) => {
    const sensors = (Array.isArray(req.body?.sensors) ? req.body.sensors : []).slice(0, 10).map(sensor => ({ id: cleanText(sensor.id, 30), status: cleanText(sensor.status, 30), error: cleanText(sensor.error, 150) }));
    storage.updateServer(req.agent.id, { lastSeenAt: nowIso(), sensors, queueDepth: integer(req.body?.queueDepth, 0, 0, 100000), agentVersion: cleanText(req.body?.version, 20) });
    res.json({ ok: true });
  });
  app.post("/api/v1/logs", agent, (req, res) => res.status(202).json({ accepted: service.ingest(req.agent, req.body?.events) }));
  app.get("/api/v1/protection/updates", agent, (req, res) => {
    const updates = storage.protectionUpdates(integer(req.query.cursor, 0, 0, Number.MAX_SAFE_INTEGER), integer(req.query.limit, 100, 1, 500));
    res.json({ updates, nextCursor: updates.at(-1)?.cursor || integer(req.query.cursor, 0, 0, Number.MAX_SAFE_INTEGER) });
  });
  app.get("/api/v1/protection/approved", agent, (_req, res) => res.json({ entries: storage.currentProtection().filter(entry => entry.action === "approve" && Date.parse(entry.expiresAt) > Date.now() && !storage.getSettings().allowlist.includes(entry.ip)) }));
  app.use("/ops", express.static(path.join(root, "apps/dashboard")));
  app.use("/demo", express.static(path.join(root, "apps/demo")));
  app.get("/security-knight-logo.png", (_req, res) => res.sendFile(path.join(root, "security knight icon.png")));
  app.get("/", (_req, res) => res.redirect("/ops/"));
  app.use("/api", (_req, res) => res.status(404).json({ error: "Unknown API route" }));
  app.use((error, _req, res, _next) => {
    const status = error.statusCode || error.status || 500;
    if (status === 429) { res.set("Retry-After", "60"); }
    res.status(status).json({ error: status >= 500 ? "Manager error; check local configuration and storage" : error.message });
  });
  return { app, storage, service, worker, close: async () => { await worker.stop(); storage.close(); } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const config = readConfig();
    const manager = createManager(config);
    manager.storage.prune(config.retentionDays);
    manager.worker.start();
    const pruneTimer = setInterval(() => manager.storage.prune(config.retentionDays), 3600000); pruneTimer.unref();
    const server = manager.app.listen(config.port, config.host, () => console.log(`[manager] ${config.publicUrl}/ops/ · local SQLite · monitoring by default`));
    const shutdown = () => { clearInterval(pruneTimer); server.close(async () => { await manager.close(); process.exitCode = 0; }); };
    process.once("SIGTERM", shutdown); process.once("SIGINT", shutdown);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
