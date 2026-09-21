import "./dns-override.mjs";
import { chromium } from "playwright";

const CLASS_ID = "b9290c5d-5b1f-4a74-b927-0ba8e837ea08"; // completed class in the Business Studies batch

async function getSession(email, password) {
  const url = process.env.SUPABASE_URL + "/auth/v1/token?grant_type=password";
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: process.env.SUPABASE_ANON_KEY },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error("login failed: " + JSON.stringify(data));
  return data;
}

const session = await getSession("teacher2@srcc.example", "QaTest#2026Teacher");
console.log("teacher uid:", session.user.id);

const browser = await chromium.launch();
const context = await browser.newContext();
await context.addCookies([
  { name: "host-at", value: encodeURIComponent(JSON.stringify(session)), url: "http://localhost:3107" },
]);
const page = await context.newPage();
page.on("console", (m) => console.log("[console]", m.type(), m.text()));
let loggedDashboard = false;
page.on("response", async (r) => {
  if (r.url().includes("dashboard-data") && !loggedDashboard) {
    loggedDashboard = true;
    try {
      const body = await r.json();
      console.log("[dashboard-data body]", JSON.stringify({ success: body.success, classCount: body.classes?.length, error: body.error }));
    } catch (e) {
      console.log("[dashboard-data parse fail]", e.message);
    }
  }
});

await page.goto("http://localhost:3107/course-plans", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(9000);

// Pick the known class in the <select> (label contains the class's date)
await page.waitForSelector("select", { timeout: 15000 });
const selectEl = page.locator("select");
const optionValues = await selectEl.locator("option").evaluateAll((opts) => opts.map((o) => o.value));
console.log("available class options:", optionValues);
if (optionValues.includes(CLASS_ID)) {
  await selectEl.selectOption(CLASS_ID);
  await page.waitForTimeout(2000);
}

await page.screenshot({ path: "./teach-course-plans-before.png", fullPage: true });

// Click the "Chapter 1" row to mark it covered
const row = page.locator("button", { hasText: "Chapter 1: Nature of Business" });
const rowCount = await row.count();
console.log("Chapter 1 row found:", rowCount);
if (rowCount > 0) {
  await row.first().click();
  await page.waitForTimeout(2000);
}

await page.screenshot({ path: "./teach-course-plans-after.png", fullPage: true });

await browser.close();
