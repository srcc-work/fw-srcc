import "./dns-override.mjs";
import { chromium } from "playwright";

const BATCH_ID = "7dadf81d-1284-45c7-b150-ca56de4f95dc"; // Achiever XI - A (Business Studies), teacher2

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

const session = await getSession("admin@srcc.example", "QaTest#2026Admin");
console.log("admin uid:", session.user.id);

const browser = await chromium.launch();
const context = await browser.newContext();
await context.addCookies([
  { name: "admin-at", value: encodeURIComponent(JSON.stringify(session)), url: "http://localhost:3109" },
]);
const page = await context.newPage();

await page.goto("http://localhost:3109/course-plans", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4000);

await page.waitForSelector("select", { timeout: 15000 });
await page.selectOption("select", BATCH_ID);
await page.waitForTimeout(1500);

for (const title of ["Chapter 1: Nature of Business", "Chapter 2: Forms of Business Organisation"]) {
  const input = page.locator('input[placeholder="Add a topic/chapter..."]');
  await input.fill(title);
  await page.getByRole("button", { name: "Add" }).click();
  await page.waitForTimeout(1500);
}

await page.screenshot({ path: "./admin-course-plans.png", fullPage: true });
const bodyText = await page.locator("body").innerText();
console.log("RESULT", JSON.stringify({
  hasCh1: bodyText.includes("Chapter 1: Nature of Business"),
  hasCh2: bodyText.includes("Chapter 2: Forms of Business Organisation"),
}));

await browser.close();
