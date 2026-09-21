import { chromium } from "playwright";
import { readFileSync } from "fs";

export function loadSession(file) {
  const s = JSON.parse(readFileSync(file, "utf8"));
  delete s.weak_password;
  return s;
}

export async function newCtx(port, cookieName, session, opts = {}) {
  const browser = await chromium.launch();
  // Chromium resolves DNS itself (OS resolver) - ISP hijacks *.supabase.co
  // to a block page there same as it does for plain curl/Bun fetch. Route
  // through the local mini-proxy.mjs CONNECT tunnel (must be running on
  // 8899), bypass localhost so the dev-server traffic under test is untouched.
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    proxy: { server: "http://127.0.0.1:8899", bypass: "localhost,127.0.0.1" },
  });
  await context.addCookies([
    { name: cookieName, value: encodeURIComponent(JSON.stringify(session)), domain: "localhost", path: "/" },
  ]);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`[pageerror] ${e}`));
  page.on("response", (r) => { if (r.status() >= 500) errors.push(`[http ${r.status()}] ${r.url()}`); });
  page.errors = errors;
  page.base = `http://localhost:${port}`;
  page.goTo = async (path, wait = 7000) => {
    await page.goto(`${page.base}${path}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(wait);
  };
  return { browser, context, page };
}

export async function bodyText(page) {
  return (await page.textContent("body")) || "";
}
