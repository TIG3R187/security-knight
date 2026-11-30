import { cp, mkdir, writeFile, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const root = new URL("../", import.meta.url);
await mkdir(new URL("dist/", root), { recursive: true });
await cp(new URL("apps/demo/", root), new URL("dist/", root), { recursive: true });
await mkdir(new URL("dist/assets/", root), { recursive: true });
await cp(new URL("security knight icon.png", root), new URL("dist/assets/logo.png", root));
await writeFile(new URL("dist/.nojekyll", root), "");
// Validate portable references before uploading; no API, secrets, or runtime data enter this artifact.
const html = await readFile(new URL("dist/index.html", root), "utf8");
if (/(?:src|href)="\/(?!\/)/.test(html)) { throw new Error("Root-relative asset paths break repository GitHub Pages sites"); }
console.log(`Static GitHub Pages artifact: ${fileURLToPath(new URL("dist/", root))}`);
