import "dotenv/config";
import { mkdir } from "node:fs/promises";
import { Storage } from "../apps/manager/src/storage.js";
await mkdir("backups", { recursive: true, mode: 0o700 });
const target = `backups/security-knight-${new Date().toISOString().replaceAll(":", "-")}.sqlite`;
const storage = new Storage(process.env.DATABASE_PATH || "data/security-knight.sqlite");
try { await storage.backup(target); console.log(`Consistent SQLite backup saved: ${target}`); }
finally { storage.close(); }
