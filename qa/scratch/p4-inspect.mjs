import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./teacher1-session.json");
const { browser, page } = await newCtx(3107, "host-at", session);

await page.goTo("/exercises", 10000);
await page.getByRole("button", { name: "Create Exercise" }).click();
await page.waitForTimeout(1000);
const t = await bodyText(page);
console.log("MODAL_TEXT:", t.slice(t.indexOf("Question List"), t.indexOf("Question List")+400));
console.log("QUESTION_BLOCKS:", await page.locator('textarea[placeholder*="Enter the question text"]').count());
await browser.close();
