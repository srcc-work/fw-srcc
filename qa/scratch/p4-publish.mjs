import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./teacher1-session.json");
const { browser, page } = await newCtx(3107, "host-at", session);

page.on("dialog", async d => { console.log("DIALOG:", d.message()); await d.accept(); });

await page.goTo("/exercises/64cbd7ab-5a74-434c-acb2-20759cc8ff92", 10000);
let t = await bodyText(page);
console.log("BEFORE:", t.slice(0, 300));

await page.getByRole("button", { name: "Publish Exercise" }).click();
await page.waitForTimeout(3000);

t = await bodyText(page);
console.log("HAS_PUBLISHED:", t.includes("PUBLISHED"));
await browser.close();
