import { call } from "./api.js";
import { PORTAL } from "./config.js";
import { settings, teachingNow } from "./live.js";

const TEXT = { search: "Search the web for \"%s\"", ask: "Ask SRCC AI about this", quiz: "Make questions from this", plan: "Save to my teaching plan", clip: "Keep this text in my Almira" };
const LINK = { page: ["Save this page to my Almira", ["page"]], link: ["Save this link to my Almira", ["link"]] };
const MENU = [...Object.keys(TEXT), ...Object.keys(LINK)];

/** Hidden by the teacher until they click the icon, or by an open class until it ends. */
const hiddenByHand = async () => !!(await chrome.storage.session.get("hidden")).hidden;

/** Makes everything this extension shows match the moment: panel, right-click menu, number on the icon. */
let running = Promise.resolve();
const refresh = () => (running = running.then(apply).catch((err) => console.warn("Refresh failed:", err.message)));
async function apply() {
  const teaching = await teachingNow(), hidden = teaching || (await hiddenByHand());
  await chrome.storage.session.set({ teaching });
  // A disabled panel closes, and cannot be opened by accident, in every window.
  await chrome.sidePanel.setOptions({ path: "panel.html", enabled: !teaching });
  await chrome.action.setTitle({ title: teaching ? "Hidden while your class is open" : hidden ? "Hidden. Click to show" : "Open SRCC Teacher" });
  for (const id of MENU) await chrome.contextMenus.update(id, { visible: !hidden }).catch(() => {}); // not made yet
  if (hidden) await chrome.action.setBadgeText({ text: "" });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    for (const [id, title] of Object.entries(TEXT)) chrome.contextMenus.create({ id, title, contexts: ["selection"] });
    for (const [id, [title, contexts]] of Object.entries(LINK)) chrome.contextMenus.create({ id, title, contexts });
    refresh();
  });
});
chrome.runtime.onStartup.addListener(refresh);
chrome.tabs.onUpdated.addListener((_id, change) => { if (change.url || change.status) refresh(); });
chrome.tabs.onCreated.addListener(refresh);
chrome.tabs.onRemoved.addListener(refresh);
chrome.tabs.onReplaced.addListener(refresh);
chrome.permissions.onAdded.addListener(refresh);
chrome.permissions.onRemoved.addListener(refresh);
chrome.storage.session.onChanged.addListener((c) => { if (c.hidden) refresh().then(check); });
chrome.storage.local.onChanged.addListener(() => check());

// The panel must be opened straight from the click, before anything is awaited. During a class it is disabled and stays shut.
const show = (tab) => { chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {}); chrome.storage.session.remove("hidden"); };
chrome.action.onClicked.addListener(show);
chrome.commands.onCommand.addListener((name) => { if (name === "hide-now") chrome.storage.session.set({ hidden: true }); });

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const text = (info.selectionText || "").slice(0, 20000), id = info.menuItemId;
  if (id === "search") return void chrome.search.query({ text: text.slice(0, 300), disposition: "NEW_TAB" });
  show(tab);
  chrome.storage.session.set({ handoff: { action: id, text, title: (id === "link" ? "" : tab.title) || "", url: info.linkUrl || info.pageUrl || tab.url || "", at: Date.now() } });
});

// --- Every five minutes: doubts waiting, and classes about to start ---
chrome.alarms.get("check").then((a) => a || chrome.alarms.create("check", { delayInMinutes: 1, periodInMinutes: 5 }));
chrome.alarms.onAlarm.addListener((a) => { if (a.name === "check") check(); });

async function check() {
  try {
    if ((await teachingNow()) || (await hiddenByHand())) return void chrome.action.setBadgeText({ text: "" });
    const want = await settings();
    const [doubts, day] = await Promise.all([want.badge ? call("GET", "/teacher/doubts") : null, want.reminders ? call("GET", "/teacher/dashboard-data") : null]);
    const waiting = (doubts?.doubts || []).filter((d) => d.status === "NEW" || d.status === "IN_PROGRESS").length;
    // The class may have been opened while we were asking.
    if ((await teachingNow()) || (await hiddenByHand())) return;
    await chrome.action.setBadgeBackgroundColor({ color: "#F87B1B" });
    await chrome.action.setBadgeText({ text: waiting ? String(Math.min(waiting, 99)) : "" });
    const { told = [] } = await chrome.storage.session.get("told"), now = Date.now();
    for (const c of day?.classes || []) {
      const start = Date.parse(`${c.scheduledDate}T${String(c.startTime).slice(0, 5)}:00+05:30`), id = `${c.classId || c.id}-${start}`;
      if (c.status === "COMPLETED" || !(start > now && start - now <= 11 * 60000) || told.includes(id)) continue;
      told.push(id);
      chrome.notifications.create(id, { type: "basic", iconUrl: "icons/128.png", title: `Class in ${Math.max(1, Math.round((start - now) / 60000))} minutes`, message: [c.title, c.mode === "OFFLINE" ? c.roomName || "Classroom" : "Online"].join(", ") });
    }
    await chrome.storage.session.set({ told: told.slice(-50) });
  } catch { chrome.action.setBadgeText({ text: "" }); } // signed out or offline: say nothing
}
chrome.notifications.onClicked.addListener((id) => {
  chrome.notifications.clear(id);
  chrome.tabs.create({ url: `${PORTAL}/schedule` });
});
refresh();
