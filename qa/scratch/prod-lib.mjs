import { chromium } from "playwright";
import { readFileSync } from "fs";

export function loadSession(file) {
  const s = JSON.parse(readFileSync(file, "utf8"));
  delete s.weak_password;
  return s;
}

// Same-shape as lib-helpers.mjs's newCtx, but for real prod HTTPS domains -
// no localhost, no mini-proxy needed (direct connectivity confirmed 2026-09-24).
export async function newProdCtx(baseUrl, cookieName, session) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const { hostname } = new URL(baseUrl);
  await context.addCookies([
    { name: cookieName, value: encodeURIComponent(JSON.stringify(session)), domain: hostname, path: "/", secure: true },
  ]);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`[pageerror] ${e}`));
  page.on("response", (r) => { if (r.status() >= 500) errors.push(`[http ${r.status()}] ${r.url()}`); });
  page.errors = errors;
  page.base = baseUrl;
  page.goTo = async (path, wait = 8000) => {
    await page.goto(`${page.base}${path}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(wait);
  };
  return { browser, context, page };
}
