// @ts-check
// Key-page screenshots for color/layout review. APP=class|teach
const { test } = require("@playwright/test");
const { readFileSync, mkdirSync } = require("fs");
const path = require("path");
const APP = process.env.APP || "class";
const CFG = {
  class: { url: "http://localhost:3108", cookie: "learn-at", email: "student@srcc.example", password: "QaTest#2026Student",
    pages: (process.env.PAGES ? process.env.PAGES.split(",") : ["/", "/batches", "/doubts", "/fees", "/resources", "/recordings", "/schedule", "/exercises", "/assignments"]) },
  teach: { url: "http://localhost:3107", cookie: "host-at", email: "teacher2@srcc.example", password: "QaTest12345!",
    pages: (process.env.PAGES ? process.env.PAGES.split(",") : ["/", "/batches", "/doubts", "/earnings", "/recordings", "/schedule", "/attendance", "/assessments"]) },
}[APP];
const SHOTS = path.join(__dirname, "..", "screenshots", "pages-color-qa");
mkdirSync(SHOTS, { recursive: true });
function envVal(k) {
  const t = readFileSync(path.join(__dirname, "..", "..", "..", "frontends", APP, ".env.local"), "utf8");
  const m = t.match(new RegExp(`^${k}=(.*)$`, "m")); return m ? m[1].trim() : "";
}
test(`${APP}: key pages`, async ({ browser }) => {
  test.setTimeout(900000);
  const res = await fetch(`${envVal("NEXT_PUBLIC_SUPABASE_URL")}/auth/v1/token?grant_type=password`, {
    method: "POST", headers: { apikey: envVal("NEXT_PUBLIC_SUPABASE_ANON_KEY"), "Content-Type": "application/json" },
    body: JSON.stringify({ email: CFG.email, password: CFG.password }) });
  const s = await res.json(); delete s.weak_password;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies([{ name: CFG.cookie, value: encodeURIComponent(JSON.stringify(s)), domain: "localhost", path: "/", secure: false }]);
  const page = await ctx.newPage();
  for (const p of CFG.pages) {
    await page.goto(CFG.url + p, { waitUntil: "domcontentloaded" }).catch(() => {});
    await page.waitForTimeout(Number(process.env.WAIT||40000));
    await page.screenshot({ path: path.join(SHOTS, `${APP}${p === "/" ? "-home" : p.replace(/\//g, "-")}.png`) });
  }
  await ctx.close();
});
