import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

await page.goTo("/take-exam/64cbd7ab-5a74-434c-acb2-20759cc8ff92", 10000);
await page.getByRole("button", { name: "Enter Fullscreen & Begin" }).click();
await page.waitForTimeout(2000);
let t = await bodyText(page);
console.log("ERRORS:", page.errors);
console.log("SNIPPET:", t.slice(0, 900));
await browser.close();
