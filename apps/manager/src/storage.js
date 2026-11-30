import { DatabaseSync, backup } from "node:sqlite";
import { mkdirSync, chmodSync } from "node:fs";
import path from "node:path";
import { createHash, randomBytes, randomUUID } from "node:crypto";

export const nowIso = () => new Date().toISOString();
export const hashKey = (key) => createHash("sha256").update(key).digest("hex");
const read = (row) => row ? JSON.parse(row.body) : null;

export class Storage {
  constructor(filename = "data/security-knight.sqlite") {
    if (filename !== ":memory:") { mkdirSync(path.dirname(path.resolve(filename)), { recursive: true, mode: 0o700 }); }
    this.db = new DatabaseSync(filename);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS migrations(version INTEGER PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS servers(id TEXT PRIMARY KEY, key_hash TEXT UNIQUE NOT NULL, body TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL,
        server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE, group_key TEXT NOT NULL,
        received_at TEXT NOT NULL, body TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS events_group ON events(group_key, received_at);
      CREATE INDEX IF NOT EXISTS events_time ON events(received_at);
      CREATE TABLE IF NOT EXISTS incidents(id TEXT PRIMARY KEY, body TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS incidents_time ON incidents(json_extract(body,'$.receivedAt'));
      CREATE INDEX IF NOT EXISTS incidents_source ON incidents(json_extract(body,'$.source'));
      CREATE INDEX IF NOT EXISTS incidents_status ON incidents(json_extract(body,'$.status'));
      CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, event_id TEXT UNIQUE NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        attempts INTEGER NOT NULL DEFAULT 0, due_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', body TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS jobs_due ON jobs(status, due_at);
      CREATE TABLE IF NOT EXISTS protection(seq INTEGER PRIMARY KEY AUTOINCREMENT, ip TEXT NOT NULL, body TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS settings(id TEXT PRIMARY KEY, body TEXT NOT NULL);
      INSERT OR IGNORE INTO migrations VALUES(1);`);
    if (filename !== ":memory:") { chmodSync(filename, 0o600); }
  }
  transaction(fn) {
    this.db.exec("BEGIN IMMEDIATE");
    try { const result = fn(); this.db.exec("COMMIT"); return result; }
    catch (error) { this.db.exec("ROLLBACK"); throw error; }
  }
  getSettings() {
    return read(this.db.prepare("SELECT body FROM settings WHERE id='operator'").get()) || { allowlist: [], mutedSources: [] };
  }
  saveSettings(settings) {
    this.db.prepare("INSERT OR REPLACE INTO settings VALUES('operator',?)").run(JSON.stringify(settings));
    return settings;
  }
  createServer(name) {
    const apiKey = `sk_agent_${randomBytes(32).toString("hex")}`;
    const server = { id: randomUUID(), name, enabled: true, createdAt: nowIso(), lastSeenAt: null, sensors: [], queueDepth: 0 };
    this.db.prepare("INSERT INTO servers VALUES(?,?,?)").run(server.id, hashKey(apiKey), JSON.stringify(server));
    return { ...server, apiKey };
  }
  rotateServer(id) {
    const apiKey = `sk_agent_${randomBytes(32).toString("hex")}`;
    const result = this.db.prepare("UPDATE servers SET key_hash=? WHERE id=?").run(hashKey(apiKey), id);
    return result.changes ? { id, apiKey } : null;
  }
  getServer(id) { return read(this.db.prepare("SELECT body FROM servers WHERE id=?").get(id)); }
  authenticateAgent(key) {
    const server = read(this.db.prepare("SELECT body FROM servers WHERE key_hash=?").get(hashKey(key)));
    return server?.enabled ? server : null;
  }
  updateServer(id, changes) {
    const server = this.getServer(id);
    if (!server) { return null; }
    Object.assign(server, changes);
    this.db.prepare("UPDATE servers SET body=? WHERE id=?").run(JSON.stringify(server), id);
    return server;
  }
  listServers() { return this.db.prepare("SELECT body FROM servers ORDER BY rowid DESC").all().map(read); }
  deleteServer(id) {
    return this.transaction(() => {
      this.db.prepare("DELETE FROM incidents WHERE json_extract(body,'$.serverId')=?").run(id);
      return this.db.prepare("DELETE FROM servers WHERE id=?").run(id).changes > 0;
    });
  }
  acceptEvent(event) {
    return this.transaction(() => {
      if (this.db.prepare("SELECT id FROM events WHERE id=?").get(event.id)) { return { duplicate: true }; }
      this.db.prepare("INSERT INTO events(id,server_id,group_key,received_at,body) VALUES(?,?,?,?,?)")
        .run(event.id, event.serverId, event.groupKey, event.receivedAt, JSON.stringify(event));
      const previous = read(this.db.prepare("SELECT body FROM incidents WHERE id=?").get(event.groupKey));
      const incident = { ...event, id: event.groupKey, firstSeenAt: previous?.firstSeenAt || event.receivedAt,
        count: (previous?.count || 0) + 1, status: previous?.status || "open" };
      this.db.prepare("INSERT OR REPLACE INTO incidents VALUES(?,?)").run(incident.id, JSON.stringify(incident));
      if (!previous) {
        this.db.prepare("INSERT INTO jobs(id,event_id,due_at,body) VALUES(?,?,?,?)")
          .run(randomUUID(), event.id, Date.now(), JSON.stringify({ event, incidentId: incident.id, delivered: [] }));
      }
      return { duplicate: false, incident };
    });
  }
  listIncidents() { return this.db.prepare("SELECT body FROM incidents ORDER BY rowid DESC").all().map(read); }
  queryIncidents({ source, status, search, limit }) {
    const clauses = []; const values = [];
    if (source) { clauses.push("json_extract(body,'$.source')=?"); values.push(source); }
    if (status) { clauses.push("json_extract(body,'$.status')=?"); values.push(status); }
    if (search) {
      clauses.push("instr(lower(coalesce(json_extract(body,'$.serverName'),'') || ' ' || coalesce(json_extract(body,'$.ip'),'') || ' ' || coalesce(json_extract(body,'$.story'),'')),?)>0");
      values.push(search.toLowerCase());
    }
    const where = clauses.length ? ` WHERE ${clauses.join(" AND ")}` : "";
    const matching = this.db.prepare(`SELECT count(*) count FROM incidents${where}`).get(...values).count;
    const totals = this.db.prepare("SELECT count(*) count, coalesce(sum(json_extract(body,'$.status')='open'),0) open FROM incidents").get();
    return { summary: { events: this.eventCount(), incidents: totals.count, open: totals.open }, matching,
      incidents: this.db.prepare(`SELECT body FROM incidents${where} ORDER BY json_extract(body,'$.receivedAt') DESC LIMIT ?`).all(...values, limit).map(read) };
  }
  updateIncident(id, changes) {
    const incident = read(this.db.prepare("SELECT body FROM incidents WHERE id=?").get(id));
    if (!incident) { return null; }
    Object.assign(incident, changes);
    this.db.prepare("UPDATE incidents SET body=? WHERE id=?").run(JSON.stringify(incident), id);
    return incident;
  }
  eventCount() { return this.db.prepare("SELECT count(*) AS count FROM events").get().count; }
  nextJob() {
    const row = this.db.prepare("SELECT * FROM jobs WHERE status='pending' AND due_at<=? ORDER BY due_at LIMIT 1").get(Date.now());
    return row ? { ...row, payload: JSON.parse(row.body) } : null;
  }
  saveJob(job, { complete = false, error = null, checkpoint = false } = {}) {
    const attempts = job.attempts + (error ? 1 : 0);
    const status = complete ? "done" : attempts >= 8 ? "failed" : "pending";
    const body = { ...job.payload, error: error ? "Delivery failed; check integration settings and retry." : null };
    this.db.prepare("UPDATE jobs SET body=?, attempts=?, due_at=?, status=? WHERE id=?")
      .run(JSON.stringify(body), attempts, checkpoint ? Date.now() : Date.now() + Math.min(300000, 2000 * 2 ** attempts), status, job.id);
  }
  jobStats() {
    return Object.fromEntries(this.db.prepare("SELECT status,count(*) AS count FROM jobs GROUP BY status").all().map(row => [row.status, row.count]));
  }
  retryJobs() { return this.db.prepare("UPDATE jobs SET status='pending',attempts=0,due_at=0 WHERE status='failed'").run().changes; }
  addProtection(entry) {
    const result = this.db.prepare("INSERT INTO protection(ip,body) VALUES(?,?)").run(entry.ip, JSON.stringify(entry));
    return { ...entry, cursor: Number(result.lastInsertRowid) };
  }
  protectionUpdates(cursor = 0, limit = 100) {
    return this.db.prepare("SELECT seq,body FROM protection WHERE seq>? ORDER BY seq ASC LIMIT ?").all(cursor, limit)
      .map(row => ({ ...JSON.parse(row.body), cursor: row.seq }));
  }
  currentProtection() {
    return this.db.prepare("SELECT p.seq,p.body FROM protection p JOIN (SELECT ip,max(seq) seq FROM protection GROUP BY ip) latest ON p.seq=latest.seq")
      .all().map(row => ({ ...JSON.parse(row.body), cursor: row.seq }));
  }
  prune(days = 30) {
    const before = new Date(Date.now() - days * 86400000).toISOString();
    this.transaction(() => {
      this.db.prepare("DELETE FROM events WHERE received_at<? AND id NOT IN (SELECT event_id FROM jobs WHERE status!='done')").run(before);
      this.db.prepare("DELETE FROM incidents WHERE json_extract(body,'$.receivedAt')<?").run(before);
    });
  }
  async backup(filename) { await backup(this.db, filename); chmodSync(filename, 0o600); }
  close() { this.db.close(); }
}
export function createStorage(config = {}) { return new Storage(config.databasePath || "data/security-knight.sqlite"); }
