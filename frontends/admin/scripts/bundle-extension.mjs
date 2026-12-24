// Packs the browser extension into public/browser-extension.json so the portal can offer it as
// a download with the right addresses filled in. The result is committed: where only this
// folder is deployed, the last packed version is used.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

const source = "../../browser-extension";
if (existsSync(`${source}/build.mjs`)) {
  const out = mkdtempSync(join(tmpdir(), "srcc-extension-"));
  try {
    execFileSync(process.execPath, [`${source}/build.mjs`], { env: { ...process.env, PORTAL_URL: "https://portal.invalid", API_URL: "https://api.invalid", OUT_DIR: out }, stdio: "ignore" });
    const files = {};
    const walk = (dir) => { for (const f of readdirSync(dir).sort()) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p); else files[relative(out, p)] = readFileSync(p).toString("base64"); } };
    walk(out);
    writeFileSync("public/browser-extension.json", JSON.stringify(files));
  } finally { rmSync(out, { recursive: true, force: true }); }
}
