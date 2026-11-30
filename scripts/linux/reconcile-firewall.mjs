#!/usr/bin/env node
// Explicit root-only helper, separate from the unprivileged agent. Owns one nftables table.
import "dotenv/config";
import { execFileSync } from "node:child_process";
import { isIP } from "node:net";
import { managerRequest } from "../../apps/agent/src/manager-client.js";
const args = process.argv.slice(2);
if (args.includes("--help")) { console.log("Usage: sudo --preserve-env=MANAGER_URL,AGENT_API_KEY,TRUSTED_IPS node scripts/linux/reconcile-firewall.mjs --enable\nTo remove only Security Knight rules: sudo node scripts/linux/reconcile-firewall.mjs --remove\nSet TRUSTED_IPS to exact management/SSH and manager IPs, comma-separated. Re-run to reconcile revocations; kernel timeouts expire rules."); process.exit(0); }
if (process.getuid?.() !== 0 || process.platform !== "linux") { throw new Error("This optional helper requires a Linux administrator; normal agents never need root"); }
if (args.includes("--remove")) { execFileSync("nft", ["delete", "table", "inet", "security_knight"], { stdio: "inherit" }); process.exit(0); }
if (!args.includes("--enable")) { throw new Error("Explicit --enable required. Read docs/PROTECTION.md before enabling firewall changes."); }
const trusted = (process.env.TRUSTED_IPS || "").split(",").map(ip => ip.trim()).filter(Boolean);
if (!trusted.length || trusted.some(ip => !isIP(ip))) { throw new Error("Set TRUSTED_IPS to exact SSH/management and manager IP addresses first"); }
const result = await managerRequest({ managerUrl: process.env.MANAGER_URL, apiKey: process.env.AGENT_API_KEY }, "/api/v1/protection/approved");
const entries = result.entries.filter(entry => isIP(entry.ip) && !trusted.includes(entry.ip) && Date.parse(entry.expiresAt) > Date.now());
// nft applies the complete batch atomically. No other tables, chains, or firewall configuration are flushed.
let exists = true;
try { execFileSync("nft", ["list", "table", "inet", "security_knight"], { stdio: "ignore" }); } catch { exists = false; }
const lines = [exists ? "delete table inet security_knight" : "", "table inet security_knight {", "set blocked4 { type ipv4_addr; flags timeout; }", "set blocked6 { type ipv6_addr; flags timeout; }", "chain incoming { type filter hook input priority -5; policy accept; ip saddr @blocked4 drop; ip6 saddr @blocked6 drop; }", "}"];
for (const entry of entries) {
  const seconds = Math.max(1, Math.min(86400, Math.floor((Date.parse(entry.expiresAt) - Date.now()) / 1000)));
  lines.push(`add element inet security_knight blocked${isIP(entry.ip) === 4 ? 4 : 6} { ${entry.ip} timeout ${seconds}s }`);
}
execFileSync("nft", ["-f", "-"], { input: lines.filter(Boolean).join("\n"), stdio: ["pipe", "inherit", "inherit"] });
console.log(`Reconciled ${entries.length} reviewed IPs in inet/security_knight. Re-run after revocations; timeouts expire automatically.`);
