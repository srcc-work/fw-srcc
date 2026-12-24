// node build.mjs                                                     -> local addresses
// PORTAL_URL=https://teach.x.in API_URL=https://api.x.in node build.mjs   -> live addresses
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), out = process.env.OUT_DIR || join(here, "dist");
const origin = (name, fallback) => {
  const url = new URL(process.env[name] || fallback);
  if (url.protocol !== "https:" && url.hostname !== "localhost") throw new Error(`${name} must start with https://`);
  return url.origin;
};
const PORTAL = origin("PORTAL_URL", "http://localhost:3107"), API = origin("API_URL", "http://localhost:3101");
// Match patterns cannot contain a port.
const pattern = (o) => `${new URL(o).protocol}//${new URL(o).hostname}/*`;

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(here, "src"), out, { recursive: true });
writeFileSync(join(out, "config.js"), `export const PORTAL = ${JSON.stringify(PORTAL)};\nexport const API = ${JSON.stringify(API)};\n`);
writeFileSync(join(out, "manifest.json"), JSON.stringify({
  manifest_version: 3,
  name: "SRCC Teacher",
  version: "1.0.0",
  description: "Search, ask AI, answer doubts, plan lessons and take attendance from any web page.",
  minimum_chrome_version: "116",
  icons: { 16: "icons/16.png", 48: "icons/48.png", 128: "icons/128.png" },
  action: { default_title: "Open SRCC Teacher" },
  background: { service_worker: "background.js" },
  side_panel: { default_path: "panel.html" },
  // activeTab: a page can be read only after the teacher clicks the icon or menu on it.
  permissions: ["activeTab", "contextMenus", "cookies", "scripting", "search", "sidePanel", "storage"],
  host_permissions: [...new Set([pattern(PORTAL), pattern(API)])],
}, null, 2));
console.log(`Built ${out}\nPortal ${PORTAL}\nAPI ${API}`);
