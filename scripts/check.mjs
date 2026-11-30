import { readdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const filename = `${dir}/${entry.name}`;
    if (entry.name === "node_modules") { continue; }
    if (entry.isDirectory()) { await walk(filename); }
    else if (/\.(mjs|js)$/.test(filename)) {
      const result = spawnSync(process.execPath, ["--check", filename], { encoding: "utf8" });
      if (result.status) { console.error(result.stderr); process.exitCode = 1; }
    }
  }
}
for (const dir of ["apps", "scripts", "test"]) { await walk(dir); }
if (!process.exitCode) { console.log("JavaScript syntax checks passed."); }
