import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./teacher1-session.json");
const { browser, page } = await newCtx(3107, "host-at", session);

await page.goTo("/exercises/64cbd7ab-5a74-434c-acb2-20759cc8ff92", 10000);
const t = await bodyText(page);
console.log("HAS_STUDENT:", t.includes("SRCC Student"));
console.log("HAS_100:", t.includes("100"));
console.log("SNIPPET:", t.slice(t.indexOf("Export Results"), t.indexOf("Export Results") + 400));
await browser.close();
