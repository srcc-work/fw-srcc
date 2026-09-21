import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

page.on("console", msg => console.log("CONSOLE:", msg.text()));
page.on("requestfailed", req => console.log("REQFAIL:", req.url(), req.failure()?.errorText));
page.on("response", r => { if (r.url().includes("doubts")) console.log("RESP:", r.status(), r.url()); });

await page.goTo("/doubts", 10000);
const select = page.locator("select").first();
await select.selectOption({ index: 2 });
await page.locator('input[placeholder="What\'s the doubt?"]').fill("QA test doubt: interest rate question");
await page.locator('textarea').first().fill("QA cross-role pipeline test description.");
await page.setInputFiles('input[type="file"]', "./qa-doubt-attachment.txt");
await page.waitForTimeout(500);
await page.getByRole("button", { name: "Submit Doubt" }).click();
await page.waitForTimeout(10000);

const t = await bodyText(page);
console.log("HAS_NEW_DOUBT:", t.includes("interest rate question"));
await browser.close();
