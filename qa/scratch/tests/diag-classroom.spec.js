// @ts-check
const { test, expect } = require("@playwright/test");
const { readFileSync } = require("fs");
const path = require("path");

const CLASS_URL = "http://localhost:3108";
const ECON_CLASS_ID = "84e46d0e-7ce1-4d40-ad9d-9866b0b753d9";

function loadSession(file) {
  const s = JSON.parse(readFileSync(path.join(__dirname, "..", file), "utf8"));
  delete s.weak_password;
  return s;
}

test("diag: student joins econ class, capture console+network", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const session = loadSession("student-session.json");
  await ctx.addCookies([{
    name: "learn-at",
    value: encodeURIComponent(JSON.stringify(session)),
    domain: new URL(CLASS_URL).hostname,
    path: "/",
    secure: false,
  }]);
  const page = await ctx.newPage();
  page.on("console", (msg) => console.log("[console]", msg.type(), msg.text()));
  page.on("pageerror", (err) => console.log("[pageerror]", err.message));
  page.on("requestfailed", (req) => console.log("[requestfailed]", req.url(), req.failure()?.errorText));
  page.on("response", (res) => {
    if (res.status() >= 400) console.log("[response>=400]", res.status(), res.url());
  });

  await page.goto(`${CLASS_URL}/classroom/${ECON_CLASS_ID}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(15000);
  await page.screenshot({ path: "diag-screenshots/econ-15s.png", fullPage: true });
  console.log("BODY TEXT:", (await page.textContent("body"))?.slice(0, 500));
});
