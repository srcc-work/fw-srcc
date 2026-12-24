// node build.mjs                                                     -> local addresses
// PORTAL_URL=https://teach.x.in API_URL=https://api.x.in node build.mjs   -> live addresses
// ROLE=ADMIN PORTAL_URL=https://admin.x.in ...                       -> for the office
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), out = process.env.OUT_DIR || join(here, "dist");
const origin = (name, fallback) => {
  const url = new URL(process.env[name] || fallback);
  if (url.protocol !== "https:" && url.hostname !== "localhost") throw new Error(`${name} must start with https://`);
  return url.origin;
};
const ROLE = process.env.ROLE === "ADMIN" ? "ADMIN" : "TEACHER", NAME = ROLE === "ADMIN" ? "SRCC Admin" : "SRCC Teacher";
const PORTAL = origin("PORTAL_URL", ROLE === "ADMIN" ? "http://localhost:3109" : "http://localhost:3107"), API = origin("API_URL", "http://localhost:3101");
// Match patterns cannot contain a port.
const pattern = (o) => `${new URL(o).protocol}//${new URL(o).hostname}/*`;

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(here, "src"), out, { recursive: true });
writeFileSync(join(out, "config.js"), `export const PORTAL = ${JSON.stringify(PORTAL)};\nexport const API = ${JSON.stringify(API)};\nexport const ROLE = ${JSON.stringify(ROLE)};\n`);
writeFileSync(join(out, "manifest.json"), JSON.stringify({
  manifest_version: 3,
  name: NAME,
  version: "3.0.0",
  description: "A browser bar, a drawing board, AI and your Almira beside any web page. The panel hides while a live class is open.",
  minimum_chrome_version: "116",
  icons: { 16: "icons/16.png", 48: "icons/48.png", 128: "icons/128.png" },
  action: { default_title: `Open ${NAME}` },
  background: { service_worker: "background.js", type: "module" },
  commands: {
    _execute_action: { suggested_key: { default: "Alt+Shift+S" } },
    "hide-now": { suggested_key: { default: "Alt+Shift+H" }, description: "Hide the panel now" },
    board: { suggested_key: { default: "Alt+Shift+B" }, description: "Open the board (also during a class)" },
    write: { suggested_key: { default: "Alt+Shift+W" }, description: "Write on this web page (also during a class)" },
  },
  side_panel: { default_path: "panel.html" },
  // activeTab: a page can be read only after the teacher clicks the icon or menu on it.
  permissions: ["activeTab", "alarms", "contextMenus", "cookies", "notifications", "scripting", "search", "sidePanel", "storage", "unlimitedStorage"],
  host_permissions: [...new Set([pattern(PORTAL), pattern(API)])],
  // Asked for only in Settings: hiding during Google Meet and Zoom, and using every page without clicking the icon.
  optional_host_permissions: ["https://meet.google.com/*", "https://*.zoom.us/*", "<all_urls>"],
}, null, 2));
console.log(`Built ${out}\nPortal ${PORTAL}\nAPI ${API}`);
