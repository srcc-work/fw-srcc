import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

for (const [file, label] of [["student-session.json", "SRCC Student"], ["newstudent-session.json", "QA Test Student"]]) {
  const session = loadSession(file);
  const { browser, page } = await newCtx(3108, "learn-at", session);
  await page.goTo("/schedule", 10000);
  let t = await bodyText(page);
  // try dedicated attendance nav item if exists
  await browser.close();
  console.log(label, "SCHEDULE_SNIPPET:", t.slice(0, 200));
}
