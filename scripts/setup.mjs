import { readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
try {
  await readFile(".env");
  console.log(".env already exists; kept your configuration. Set a unique operator key of at least 32 characters if needed.");
} catch (error) {
  if (error.code !== "ENOENT") { throw error; }
  const template = await readFile(".env.example", "utf8");
  const key = randomBytes(32).toString("hex");
  await writeFile(".env", template.replace("MANAGER_ADMIN_KEY=", `MANAGER_ADMIN_KEY=${key}`), { flag: "wx", mode: 0o600 });
  console.log("Created local .env with a random operator key. Run npm start, then open http://localhost:4000. Copy MANAGER_ADMIN_KEY from .env into the dashboard sign-in form.");
}
