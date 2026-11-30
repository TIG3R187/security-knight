import { DatabaseSync } from "node:sqlite";
import { mkdirSync, chmodSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { managerRequest } from "./manager-client.js";

export class EventQueue {
  constructor(filename, maxSize = 10000) {
    if (filename !== ":memory:") { mkdirSync(path.dirname(path.resolve(filename)), { recursive: true, mode: 0o700 }); }
    this.db = new DatabaseSync(filename);
    this.db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS queue(id TEXT PRIMARY KEY,body TEXT NOT NULL,rejected INTEGER DEFAULT 0); CREATE TABLE IF NOT EXISTS state(id TEXT PRIMARY KEY,body TEXT NOT NULL);");
    if (filename !== ":memory:") { chmodSync(filename, 0o600); }
    this.maxSize = maxSize; this.running = false; this.failures = 0; this.nextAttempt = 0;
  }
  count() { return this.db.prepare("SELECT count(*) count FROM queue WHERE rejected=0").get().count; }
  rejectedCount() { return this.db.prepare("SELECT count(*) count FROM queue WHERE rejected=1").get().count; }
  enqueue(report) {
    if (this.db.prepare("SELECT count(*) count FROM queue").get().count >= this.maxSize) { throw new Error("Agent spool is full; restore manager connectivity or inspect rejected reports"); }
    const item = { ...report, id: randomUUID(), rawLine: String(report.rawLine).slice(0, 8000)
      .replace(/([?&](?:token|key|password|secret|authorization|access_token)=)[^&\s"]+/gi, "$1[redacted]")
      .replace(/(Bearer\s+)\S+/gi, "$1[redacted]") };
    this.db.prepare("INSERT INTO queue(id,body) VALUES(?,?)").run(item.id, JSON.stringify(item));
    return item.id;
  }
  getState(key) { const row = this.db.prepare("SELECT body FROM state WHERE id=?").get(key); return row ? JSON.parse(row.body) : null; }
  saveState(key, value) { this.db.prepare("INSERT OR REPLACE INTO state VALUES(?,?)").run(key, JSON.stringify(value)); }
  async flush(config, { force = false } = {}) {
    if (this.running || (!force && Date.now() < this.nextAttempt)) { return; }
    this.running = true;
    try {
      const rows = this.db.prepare("SELECT id,body FROM queue WHERE rejected=0 ORDER BY rowid LIMIT 25").all();
      if (!rows.length) { return; }
      const send = async batch => {
        await managerRequest(config, "/api/v1/logs", { events: batch.map(row => JSON.parse(row.body)) });
        this.db.exec("BEGIN IMMEDIATE");
        try { for (const row of batch) { this.db.prepare("DELETE FROM queue WHERE id=?").run(row.id); } this.db.exec("COMMIT"); }
        catch (error) { this.db.exec("ROLLBACK"); throw error; }
      };
      try { await send(rows); }
      catch (error) {
        if (error.status !== 400) { throw error; }
        for (const row of rows) {
          try { await send([row]); }
          catch (singleError) { if (singleError.status !== 400) { throw singleError; } this.db.prepare("UPDATE queue SET rejected=1 WHERE id=?").run(row.id); }
        }
      }
      this.failures = 0; this.nextAttempt = 0;
    } catch (error) {
      this.failures++; this.nextAttempt = Date.now() + Math.min(60000, 1000 * 2 ** Math.min(this.failures, 6)) + Math.random() * 1000;
      throw error;
    } finally { this.running = false; }
  }
  close() { this.db.close(); }
}
