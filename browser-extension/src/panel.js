import { call, PORTAL_NAME, SignInError } from "./api.js";
import { PORTAL, ROLE } from "./config.js";
import { keepText, sendFile } from "./files.js";
import { MEETINGS, settings, teachingNow } from "./live.js";

const ADMIN = ROLE === "ADMIN", NAME = ADMIN ? "SRCC Admin" : "SRCC Teacher";
const $ = (s) => document.querySelector(s), view = $("#view");
/** Builds an element. Text is always set as text, never as HTML. */
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k.startsWith("on") ? n.addEventListener(k.slice(2), v) : k in n && k !== "list" ? (n[k] = v) : n.setAttribute(k, v);
  n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return n;
}
const ICONS = { browser: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18", board: "M3 4h18v12H3zM12 16v2M8 21l4-3 4 3M7 12l3-4 3 3 4-4", back: "M15 5l-7 7 7 7", forward: "M9 5l7 7-7 7", reload: "M20 5v5h-5M20 10a8 8 0 1 0 1 5", add: "M12 5v14M5 12h14", close: "M6 6l12 12M18 6L6 18", today: "M4 5h16v15H4zM4 10h16M8 3v4M16 3v4", ask: "M12 3l2 5.5L19.5 10.5 14 12.5 12 18l-2-5.5L4.5 10.5 10 8.5zM19 16v5M16.5 18.5h5", almira: "M5 3h14v17H5zM12 3v17M9.5 11v2M14.5 11v2M7 20v2M17 20v2", doubts: "M4 4h16v12h-9l-5 4v-4H4zM9.5 8.5a2.5 2.5 0 1 1 2.5 2.5v.5M12 13.5v.01", more: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z", search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5", quiz: "M6 3h12v18H6zM9 8h6M9 12h6M9 16h3", plan: "M4 6h16M4 12h16M4 18h10M18 16v5M15.5 18.5h5", tasks: "M4 6l2 2 3-4M12 6h8M4 13l2 2 3-4M12 13h8M4 20h16", settings: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4", hide: "M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6M4 4l16 16", folder: "M3 6h7l2 2h9v11H3z", file: "M6 3h8l4 4v14H6zM14 3v4h4", link: "M10 14l4-4M8 12l-2 2a3.5 3.5 0 0 0 5 5l2-2M16 12l2-2a3.5 3.5 0 0 0-5-5l-2 2", portal: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" };
function icon(name) {
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), path = document.createElementNS(NS, "path");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true"); path.setAttribute("d", ICONS[name]); svg.append(path); return svg;
}
const card = (...kids) => el("section", { className: "card" }, ...kids);
const button = (text, onclick, plain) => el("button", { type: "button", className: plain ? "plain" : "", onclick }, text);
const field = (label, input) => el("label", {}, label, input);
const select = (options, value) => { const s = el("select", {}, options.map(([v, t]) => el("option", { value: v }, t))); if (value !== undefined) s.value = value; return s; };
const openPortal = (path = "/") => chrome.tabs.create({ url: PORTAL + path });
let timer; const toast = (t) => { $("#toast").textContent = t; clearTimeout(timer); timer = setTimeout(() => ($("#toast").textContent = ""), 4000); };
const today = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10); // India date

/** Chrome lets us use a page only after a click on our icon there, unless the person allowed all pages. */
class PageError extends Error { constructor() { super("Click the SRCC icon in the toolbar while on this page, then try again. Some browser pages cannot be used."); } }
const allPages = () => chrome.permissions.contains({ origins: ["<all_urls>"] }), allowPages = () => chrome.permissions.request({ origins: ["<all_urls>"] });

function problem(err) {
  if (err instanceof PageError) { const box = el("div", { className: "stack" }, el("p", { className: "error", role: "alert" }, err.message)); allPages().then((yes) => { if (!yes) box.append(button("Allow on every page", async () => { if (await allowPages()) box.replaceChildren(el("p", { className: "good" }, "Allowed. Please try again.")); }, true)); }); return box; }
  if (err instanceof SignInError) return el("div", {}, el("p", {}, err.message), el("p", { className: "muted" }, "Then come back and open this again."), button(`Open ${PORTAL_NAME}`, () => openPortal()));
  return el("p", { className: "error", role: "alert" }, err.message);
}
/** Runs work while a button is disabled, and shows any error in `out`. */
async function busy(btn, out, work, wait = "Working...") {
  btn.disabled = true; out.replaceChildren(el("p", { className: "muted", role: "status" }, wait));
  try { await work(); } catch (err) { out.replaceChildren(problem(err)); } finally { btn.disabled = false; }
}
async function pageText(selectionOnly) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, args: [selectionOnly], func: (only) => (only ? String(getSelection()) : String(getSelection()) || document.body.innerText) });
    const text = (r.result || "").trim().slice(0, 20000);
    if (!text) throw new Error(selectionOnly ? "Select some text on the page first." : "There is no text on this page.");
    return text;
  } catch (err) { throw /access|permission|gallery|chrome:/i.test(err.message) ? new PageError() : err; }
}
let batchCache; const batches = async () => (batchCache ??= (await call("GET", "/teacher/batches")).batches);
const batchSelect = async () => select((await batches()).map((b) => [b.id, b.name]));

// ── Today: next class, attendance, what is waiting ─────────────────────────
const minutesTo = (c) => Math.round((Date.parse(`${c.scheduledDate}T${c.startTime.slice(0, 5)}:00+05:30`) - Date.now()) / 60000);
const inWords = (m) => (m <= 0 ? "Now" : m < 60 ? `In ${m} min` : `In ${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);
function classRow(c, next) {
  const out = el("div"), offline = c.mode === "OFFLINE", id = c.classId || c.id, done = c.status === "COMPLETED";
  const kids = [el("h3", {}, c.title), el("p", { className: "muted" }, [`${c.startTime.slice(0, 5)} to ${c.endTime.slice(0, 5)}`, c.subject, offline ? c.roomName || "Classroom" : "Online", done && "Done"].filter(Boolean).join(", ")),
    el("div", { className: "row" }, !offline && !done && button("Open class", () => openPortal(`/classroom/${id}`)), button("Attendance", (e) => busy(e.target, out, () => showAttendance(id, out)), true)), out];
  return next ? el("section", { className: "card next" }, el("h2", {}, inWords(minutesTo(c))), ...kids) : el("li", {}, ...kids);
}
/** The office: what is waiting, and money and classes today. */
async function showOffice() {
  const [{ stats, attention: a }, tasks] = await Promise.all([call("GET", "/admin/dashboard-stats"), call("GET", "/tasks?mine=1&size=1").catch(() => null)]);
  const waiting = [["New registrations", a.registrations, "/enrollment"], ["New enquiries", a.enquiries, "/enquiries?stage=NEW"], ["Enquiries to call back", a.followUps, "/enquiries?due=1"], ["Overdue fee installments", a.overdueFees, "/fees"], ["Leave requests", a.leaves, "/leaves"], ["Unanswered doubts", a.doubts, "/doubts"], ["Batch change requests", a.batchChanges, "/batches"], ["Teacher applications", a.applications, "/career-applications"], ["Study seat requests", a.seatRequests, "/study-room?tab=requests"], ["Book requests", a.bookRequests, "/library"], ["Books not returned", a.overdueBooks, "/library"]].filter(([, n]) => n > 0);
  const tile = (n, label, go) => el("button", { type: "button", className: "tile", onclick: go }, el("strong", {}, n ?? "-"), label);
  return [el("div", { className: "grid" }, tile(stats.classesToday, "Classes today", () => openPortal("/schedule")), tile(`₹${new Intl.NumberFormat("en-IN", { notation: stats.revenueToday >= 1e5 ? "compact" : "standard" }).format(stats.revenueToday)}`, "Collected today", () => openPortal("/receipts")), tile(tasks && (tasks.statusCounts.TODO || 0) + (tasks.statusCounts.DOING || 0), "Tasks to do", () => open("tasks"))),
    card(el("h2", {}, waiting.length ? "Needs your attention" : "Nothing is waiting"), waiting.length ? el("ul", { className: "list" }, waiting.map(([label, n, path]) => el("li", {}, el("button", { type: "button", className: "go spread", onclick: () => openPortal(path) }, el("h3", {}, label), el("strong", {}, n))))) : el("p", { className: "muted" }, "New enquiries, requests and fees show up here."))];
}
async function showToday() {
  if (ADMIN) return showOffice();
  const [{ classes }, doubts, tasks] = await Promise.all([call("GET", "/teacher/dashboard-data"), call("GET", "/teacher/doubts").catch(() => null), call("GET", "/tasks?mine=1&size=1").catch(() => null)]);
  const mine = (classes || []).filter((c) => c.scheduledDate === today()).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const next = mine.find((c) => c.status !== "COMPLETED" && Date.parse(`${c.scheduledDate}T${c.endTime.slice(0, 5)}:00+05:30`) > Date.now()), rest = mine.filter((c) => c !== next);
  const count = (n, label, go) => el("button", { type: "button", className: "tile", onclick: go }, el("strong", {}, n ?? "-"), label);
  return [
    next ? classRow(next, true) : card(el("h2", {}, mine.length ? "No more classes today" : "No classes today"), el("p", { className: "muted" }, "A good time for doubts and plans.")),
    el("div", { className: "grid" }, count(doubts?.doubts.filter((d) => d.status === "NEW" || d.status === "IN_PROGRESS").length, "Doubts waiting", () => open("doubts")), count(tasks && (tasks.statusCounts.TODO || 0) + (tasks.statusCounts.DOING || 0), "Tasks to do", () => open("tasks")), count(tasks?.late, "Tasks late", () => open("tasks"))),
    rest.length > 0 && card(el("h2", {}, next ? "Also today" : "Today"), el("ul", { className: "list" }, rest.map((c) => classRow(c)))),
  ];
}
async function showAttendance(id, out) {
  const { students } = await call("GET", `/classes/${id}/roll-call`);
  if (students.length === 0) return out.replaceChildren(el("p", { className: "muted" }, "No students in this class."));
  const picks = students.map((s) => [s, select([["", "Not marked"], ["PRESENT", "Present"], ["LATE", "Late"], ["ABSENT", "Absent"], ["EXCUSED", "Excused"]], s.status ?? "")]);
  const msg = el("div");
  const save = button("Save attendance", (e) => busy(e.target, msg, async () => {
    const records = picks.filter(([, p]) => p.value).map(([s, p]) => ({ studentId: s.id, status: p.value }));
    if (records.length === 0) throw new Error("Mark at least one student first.");
    await call("POST", `/classes/${id}/roll-call`, { records }); out.replaceChildren(); toast("Attendance saved.");
  }));
  out.replaceChildren(el("div", { className: "stack" }, picks.map(([s, p]) => field(s.fullName, p)), el("div", { className: "row" }, button("Mark the rest present", () => picks.forEach(([, p]) => { p.value ||= "PRESENT"; }), true), save), msg));
}

// ── Browser: an address bar and favourites for the tab beside the panel ────
const SITES = [["NCERT books", "https://ncert.nic.in/textbook.php"], ["CBSE Academic", "https://cbseacademic.nic.in/"], ["ICAI", "https://www.icai.org/"], ["GST portal", "https://www.gst.gov.in/"], ["Income Tax", "https://www.incometax.gov.in/"], ["RBI", "https://www.rbi.org.in/"], ["NSE India", "https://www.nseindia.com/"], ["YouTube", "https://www.youtube.com/"]];
const favourites = async () => (await chrome.storage.local.get("favourites")).favourites ?? SITES;
const activeTab = async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
const isWeb = (url) => /^https?:\/\//i.test(url || "");
/** An address, or null when it is something to search for. Only web addresses are ever opened. */
function addressOf(text) {
  if (/\s/.test(text)) return null;
  try { const u = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`); return isWeb(u.href) && (/^https?:\/\//i.test(text) || /^[^/?#:@]+\.[a-z]{2,}(:\d+)?([/?#]|$)/i.test(text)) ? u.href : null; } catch { return null; }
}
/** Work for background.js, which can also do it during a class. */
async function run(type) {
  const tab = await activeTab(), res = await chrome.runtime.sendMessage({ type, tabId: tab?.id, windowId: tab?.windowId });
  if (!res?.ok) throw /toolbar/.test(res?.error ?? "") ? new PageError() : new Error(res?.error || "This did not work. Please try again.");
}
/** Chrome's own back and forward skip pages nobody has clicked on, such as one opened from this panel. Stepping inside the page does not. */
async function step(by) {
  const tab = await activeTab();
  try { await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: (n) => history.go(n), args: [by] }); }
  catch { await (by < 0 ? chrome.tabs.goBack() : chrome.tabs.goForward()); } // a page we may not use
}
let watchTab = null; // set while the Browser is open
chrome.tabs.onActivated.addListener(() => watchTab?.()); chrome.tabs.onUpdated.addListener((_id, c) => { if (c.title || c.status === "complete") watchTab?.(); });

async function showBrowser() {
  const bar = el("input", { type: "text", placeholder: "Search or type an address", ariaLabel: "Search or type an address", autocomplete: "off", spellcheck: false, maxLength: 2000 }), out = el("div");
  const where = select([["", "All websites"], ["site:ncert.nic.in", "NCERT"], ["site:cbseacademic.nic.in", "CBSE"], ["site:icai.org", "ICAI"], ["site:youtube.com", "YouTube"], ["filetype:pdf", "PDF files"]]), title = el("h3"), address = el("p", { className: "muted" }), sites = el("div");
  const small = (name, label, work) => el("button", { type: "button", className: "plain small", title: label, ariaLabel: label, onclick: () => work().catch(() => toast("Nothing to go to.")) }, icon(name));
  const visit = (url) => chrome.tabs.update({ url });
  const watch = async () => { const t = await activeTab(); title.textContent = t?.title || "This page"; address.textContent = isWeb(t?.url) ? new URL(t.url).hostname : t?.url ? "A browser page" : "Click the SRCC icon on this page to use it here."; if (document.activeElement !== bar) bar.value = isWeb(t?.url) ? t.url : ""; };
  const drawSites = async () => {
    const list = await favourites(), save = async (next) => { await chrome.storage.local.set({ favourites: next }); await drawSites(); };
    sites.replaceChildren(el("div", { className: "row between" }, el("h2", {}, "Favourites"), button("Add this page", (e) => busy(e.target, out, async () => {
      const t = await activeTab(); if (!t?.url) throw new PageError(); if (!isWeb(t.url)) throw new Error("Only web pages can be added."); if (list.some(([, u]) => u === t.url)) throw new Error("This page is already here.");
      if (list.length >= 40) throw new Error("Remove a favourite first: 40 is the most."); await save([...list, [(t.title || new URL(t.url).hostname).slice(0, 60), t.url]]); out.replaceChildren(); toast("Added to favourites.");
    }), true)), list.length ? el("ul", { className: "list sites" }, list.map(([name, url]) => el("li", {}, el("button", { type: "button", className: "go", title: url, onclick: () => visit(url) }, icon("browser"), el("span", {}, el("h3", {}, name), el("span", { className: "muted" }, new URL(url).hostname.replace(/^www\./, "")))), el("button", { type: "button", className: "plain small", ariaLabel: `Remove ${name}`, title: "Remove", onclick: () => save(list.filter(([, u]) => u !== url)) }, icon("close"))))) : el("div", { className: "stack" }, el("p", { className: "muted" }, "No favourites yet."), button("Bring back the usual ones", () => save(SITES), true)));
  };
  const act = (label, work, plain = true) => button(label, (e) => busy(e.target, out, async () => { await work(); out.replaceChildren(); }), plain);
  const form = el("form", { className: "stack", onsubmit: (e) => { e.preventDefault(); const text = bar.value.trim(); if (!text) return; const url = addressOf(text); bar.blur(); url ? visit(url) : chrome.search.query({ text: `${text} ${where.value}`.trim(), disposition: "CURRENT_TAB" }); } },
    el("div", { className: "row nowrap" }, small("back", "Back", () => step(-1)), small("forward", "Forward", () => step(1)), small("reload", "Reload", () => chrome.tabs.reload()), small("add", "New tab", () => chrome.tabs.create({})), el("label", { className: "grow" }, el("span", { className: "sr" }, "Search in"), where)),
    el("div", { className: "row nowrap" }, bar, el("button", { type: "submit" }, "Go")));
  bar.addEventListener("focus", () => bar.select());
  await Promise.all([watch(), drawSites()]); watchTab = watch;
  return [card(form), card(title, address, el("div", { className: "row" }, act("Write on it", () => run("write"), false), act("Put on the board", () => run("page-to-board")), act("Save to Almira", async () => { const t = await activeTab(); if (!isWeb(t?.url)) throw new PageError(); await call("POST", "/almira/links", { url: t.url, name: t.title?.slice(0, 150), parentId: null }); toast("Saved to your Almira."); }),
    act("Ask AI", async () => { const text = await pageText(false); open("ask", { text, title: (await activeTab())?.title }); }), !ADMIN && act("Make questions", async () => { const text = await pageText(false); open("quiz", { text, title: (await activeTab())?.title }); })), out), card(sites)];
}

// ── Board ──────────────────────────────────────────────────────────────────
async function showBoard() {
  const out = el("div"), keys = await chrome.commands.getAll(), key = (n) => keys.find((k) => k.name === n)?.shortcut, { board } = await chrome.storage.local.get("board"), used = board?.pages?.filter((p) => p.items.length).length ?? 0;
  const act = (label, type, plain) => button(label, (e) => busy(e.target, out, async () => { await run(type); out.replaceChildren(); }), plain);
  return [card(el("h2", {}, "Board"), el("p", {}, "A full page to draw and write on: pens, shapes, text, and paper for journals, ledgers, balance sheets and graphs."), el("p", { className: "muted" }, used ? `Your last board is still there, with ${used === 1 ? "1 page" : `${used} pages`} used.` : "It is kept on this computer until you start a new one."), act("Open the board", "board")),
    card(el("h2", {}, "On a web page"), el("p", {}, "Mark and write on the page beside this panel, or take a picture of it to the board."), el("div", { className: "row" }, act("Write on this page", "write"), act("Put it on the board", "page-to-board", true)), out),
    card(el("h2", {}, "During a class"), el("p", {}, "This panel hides, but the board does not, because students are meant to see it. Click the SRCC icon in the toolbar, or use:"), el("p", {}, `Board: ${key("board") || "no shortcut set"}`), el("p", {}, `Write on the open page: ${key("write") || "no shortcut set"}`))];
}

// ── Ask AI ─────────────────────────────────────────────────────────────────
async function showAsk(handoff) {
  const task = select([["ASK", "Answer my question"], ["EXPLAIN", "Explain simply"], ["SUMMARISE", "Make short notes"], ["LESSON_PLAN", "Write a lesson plan"], ["ANSWER_DOUBT", "Answer a student's doubt"]].filter(([t]) => !ADMIN || !["LESSON_PLAN", "ANSWER_DOUBT"].includes(t)), handoff ? "EXPLAIN" : "ASK");
  const prompt = el("textarea", { maxLength: 4000, placeholder: "Type your question" }), source = el("textarea", { value: handoff?.text ?? "", maxLength: 20000, placeholder: "Optional" }), note = el("div"), out = el("div"), talk = el("div", { className: "stack", "aria-live": "polite" });
  const said = [], fill = (only) => (e) => busy(e.target, note, async () => { source.value = await pageText(only); note.replaceChildren(); });
  const ask = button("Ask", (e) => busy(e.target, out, async () => {
    const asked = prompt.value.trim();
    // Earlier answers go along, newest first to be kept, so "make it shorter" is understood.
    const context = [source.value, said.length && `Earlier in this conversation:\n${said.join("\n\n").slice(-6000)}`].filter(Boolean).join("\n\n").slice(-20000);
    const { answer } = await call("POST", "/teacher/ai/ask", { task: task.value, prompt: asked, context }, 180000);
    said.push(`Question: ${asked || task.selectedOptions[0].text}\nAssistant: ${answer}`);
    const title = (asked || handoff?.title || "AI answer").slice(0, 80);
    talk.append(el("div", { className: "stack" }, el("p", { className: "mine" }, asked || task.selectedOptions[0].text), el("p", { className: "answer" }, answer), el("div", { className: "row" },
      button("Copy", async () => { await navigator.clipboard.writeText(answer); toast("Copied."); }, true), !ADMIN && button("Save to plan", () => open("plan", { text: answer, title }), true), button("Keep in Almira", (ev) => busy(ev.target, out, async () => { await keepText(title, answer); out.replaceChildren(); toast("Kept in your Almira."); }), true), !ADMIN && button("Make questions", () => open("quiz", { text: answer, title }), true))));
    out.replaceChildren(el("p", { className: "muted" }, "Check the answer before you use it: AI makes mistakes.")); prompt.value = ""; prompt.placeholder = "Ask something more"; task.value = "ASK"; ask.textContent = "Ask again";
  }, "Thinking..."));
  return [talk, card(field("What do you need?", task), field("Your question", prompt), field("Text to use", source),
    el("div", { className: "row" }, button("Use selected text", fill(true), true), button("Use this page", fill(false), true)), note, ask, out,
    el("p", { className: "muted" }, "Your question and the text above are sent to OpenAI. Leave out students' personal details."))];
}

// ── Questions ──────────────────────────────────────────────────────────────
async function showQuiz(handoff) {
  const text = el("textarea", { value: handoff?.text ?? "", maxLength: 60000, style: "min-height:120px" }), n = (v) => el("input", { type: "number", min: 0, max: 40, value: v }), easy = n(3), medium = n(3), hard = n(1), note = el("div"), out = el("div");
  return [card(
    field("Text to make questions from", text), el("div", { className: "row" }, button("Use selected text", (e) => busy(e.target, note, async () => { text.value = await pageText(true); note.replaceChildren(); }), true), button("Use a PDF instead", () => openPortal("/exercises"), true)), note,
    el("div", { className: "row" }, field("Easy", easy), field("Medium", medium), field("Hard", hard)),
    button("Make questions", (e) => busy(e.target, out, async () => {
      const body = new FormData(); body.set("text", text.value); body.set("easy", easy.value || "0"); body.set("medium", medium.value || "0"); body.set("hard", hard.value || "0");
      const { questions } = await call("POST", "/teacher/exams/generate-questions", body, 180000);
      const keep = questions.map((q) => [q, el("input", { type: "checkbox", checked: true })]), title = el("input", { value: (handoff?.title || "New test").slice(0, 80) }), batch = await batchSelect(), msg = el("div");
      out.replaceChildren(el("div", { className: "stack" }, el("p", {}, "Check every answer before you save."),
        el("ul", { className: "list" }, keep.map(([q, c]) => el("li", {}, el("label", { className: "check" }, c, el("span", {}, q.text)), el("p", { className: "muted" }, `${{ EASY: "Easy", MEDIUM: "Medium", HARD: "Hard" }[q.difficulty]}. Options: ${q.options.join("; ")}`), el("p", {}, `Answer: ${q.correctAnswer}`)))),
        field("Test name", title), field("Batch", batch),
        button("Save as a draft test", (ev) => busy(ev.target, msg, async () => {
          const points = { EASY: 1, MEDIUM: 2, HARD: 3 }, use = keep.filter(([, c]) => c.checked).map(([{ answerInSource, ...q }], i) => ({ ...q, qId: i + 1, type: "mcq", points: points[q.difficulty] }));
          if (use.length === 0) throw new Error("Choose at least one question.");
          await call("POST", "/teacher/exams/create", { batchId: batch.value, title: title.value.trim(), maxScore: use.reduce((s, q) => s + q.points, 0), category: (await batches()).find((b) => b.id === batch.value)?.subject || "General", durationMinutes: Math.max(10, use.length * 2), questions: use });
          msg.replaceChildren(el("p", {}, "Saved as a draft. Publish it from the portal."), button("Open tests", () => openPortal("/exercises"), true));
        })), msg));
    }, "Writing questions. This can take a minute.")), out,
  )];
}

// ── Doubts ─────────────────────────────────────────────────────────────────
async function showDoubts() {
  const { doubts } = await call("GET", "/teacher/doubts"), open_ = doubts.filter((d) => d.status === "NEW" || d.status === "IN_PROGRESS");
  if (open_.length === 0) return [card(el("h2", {}, "All answered"), el("p", { className: "muted" }, "No doubts are waiting for you."))];
  return [card(el("h2", {}, `${open_.length} waiting`), el("ul", { className: "list" }, open_.map((d) => {
    const answer = el("textarea", { ariaLabel: `Answer for ${d.studentName}` }), out = el("div");
    const li = el("li", {}, el("p", { className: "muted" }, `${d.studentName}, ${d.batchName}`), el("h3", {}, d.question), d.description && el("p", {}, d.description), answer,
      el("div", { className: "row" }, button("Send answer", (e) => busy(e.target, out, async () => {
        if (!answer.value.trim()) throw new Error("Write an answer first.");
        await call("PATCH", `/teacher/doubts/${d.id}`, { answer: answer.value.trim() }); li.remove(); toast("Answer sent.");
      })), button("Draft with AI", (e) => busy(e.target, out, async () => {
        answer.value = (await call("POST", "/teacher/ai/ask", { task: "ANSWER_DOUBT", prompt: `Subject: ${d.subject}`, context: [d.question, d.description].filter(Boolean).join("\n") }, 180000)).answer;
        out.replaceChildren(el("p", { className: "muted" }, "Check this draft before you send it."));
      }, "Writing a draft..."), true)), out);
    return li;
  })))];
}

// ── Plan ───────────────────────────────────────────────────────────────────
async function showPlan(handoff) {
  const batch = await batchSelect(), title = el("input", { value: (handoff?.title ?? "").slice(0, 120), maxLength: 200 }), date = el("input", { type: "date", value: today() }), details = el("textarea", { value: [handoff?.text, handoff?.url].filter(Boolean).join("\n\n").slice(0, 5000), maxLength: 5000, style: "min-height:140px" }), out = el("div");
  return [card(field("Batch", batch), field("What will you teach?", title), field("Date", date), field("Notes", details),
    el("div", { className: "row" }, button("Save to plan", (e) => busy(e.target, out, async () => {
      if (!title.value.trim()) throw new Error("Write what you will teach.");
      await call("POST", "/teacher/plans", { batchId: batch.value, scope: "DAILY", title: title.value.trim(), details: details.value, startDate: date.value, endDate: date.value }); out.replaceChildren(); toast("Saved to your teaching plan.");
    })), button("Open my plan", () => openPortal("/planner"), true)), out)];
}

// ── Almira: the person's own files ─────────────────────────────────────────
const sizeOf = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

async function showAlmira(handoff) {
  const box = el("div", { className: "stack" }), out = el("div"), q = el("input", { type: "search", placeholder: "Search your files", ariaLabel: "Search your files" }), pick = el("input", { type: "file", multiple: true, ariaLabel: "Files to add" });
  let folder = null, wait, round = 0;
  const load = async () => {
    const mine = ++round, p = new URLSearchParams({ size: "40" });
    if (folder) p.set("folder", folder); if (q.value.trim()) p.set("q", q.value.trim());
    let kids;
    try {
      const { items, trail, total, folderMine } = await call("GET", `/almira?${p}`);
      if (mine !== round) return;
      pick.disabled = !folderMine;
      kids = [trail.length > 0 && el("div", { className: "row" }, button("Back", () => { folder = trail.at(-2)?.id ?? null; q.value = ""; load(); }, true), el("h2", {}, trail.at(-1).name)),
        items.length === 0 ? el("p", { className: "muted" }, q.value.trim() ? "Nothing matches." : "Nothing here yet.") : el("ul", { className: "list" }, items.map((i) => el("li", {}, el("button", { type: "button", className: `go ${i.kind === "FOLDER" ? "folder" : ""}`, onclick: (e) => {
          if (i.kind === "FOLDER") { folder = i.id; q.value = ""; return load(); }
          busy(e.currentTarget, out, async () => { const { viewUrl } = await call("GET", `/almira/${i.id}/open`); await chrome.tabs.create({ url: viewUrl }); out.replaceChildren(); }, "Opening...");
        } }, icon(i.kind === "FOLDER" ? "folder" : i.kind === "LINK" ? "link" : "file"), el("span", {}, el("h3", {}, i.name), el("span", { className: "muted" }, i.kind === "FOLDER" ? `${i.inside} inside` : i.kind === "LINK" ? "Link" : sizeOf(i.size))))))),
        total > items.length && el("p", { className: "muted" }, `${items.length} of ${total} shown. Search to find the rest.`)];
    } catch (err) { if (mine !== round) return; kids = [problem(err)]; }
    box.replaceChildren(...kids.filter(Boolean));
  };
  q.addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(load, 300); });
  const add = button("Add files", () => pick.click());
  pick.addEventListener("change", () => { const files = [...pick.files]; pick.value = ""; if (files.length) busy(add, out, async () => {
    const failed = [];
    for (const f of files) { try { await sendFile(f, f.name, folder); } catch (err) { failed.push(`${f.name}: ${err.message}`); } }
    if (failed.length < files.length) load();
    out.replaceChildren(...failed.map((m) => el("p", { className: "error", role: "alert" }, m))); if (!failed.length) toast(files.length === 1 ? "File added." : `${files.length} files added.`);
  }, "Adding..."); });
  const saveLink = (url, title) => async () => { await call("POST", "/almira/links", { url, name: title?.slice(0, 150), parentId: folder }); await load(); out.replaceChildren(); toast("Saved to your Almira."); };
  const thisPage = button("Save this page", (e) => busy(e.target, out, async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!/^https?:/.test(tab?.url || "")) throw new PageError();
    await saveLink(tab.url, tab.title)();
  }), true);
  await load();
  if (handoff) busy(thisPage, out, handoff.action === "clip" ? async () => { await keepText(handoff.title, `${handoff.text}\n\n${handoff.url}`); await load(); out.replaceChildren(); toast("Kept in your Almira."); } : saveLink(handoff.url, handoff.title));
  return [card(el("div", { className: "row" }, add, thisPage, button("Open Almira", () => openPortal("/almira"), true)), pick, q, out), card(box)];
}

// ── Tasks ──────────────────────────────────────────────────────────────────
async function showTasks() {
  const [todo, doing] = await Promise.all(["TODO", "DOING"].map((s) => call("GET", `/tasks?mine=1&status=${s}&size=30`))), tasks = [...doing.tasks, ...todo.tasks];
  const title = el("input", { maxLength: 160, placeholder: "For example: check test papers" }), due = el("input", { type: "date", min: today() }), out = el("div");
  return [card(el("form", { className: "stack", onsubmit: (e) => { e.preventDefault(); busy(e.submitter, out, async () => { if (!title.value.trim()) throw new Error("Write the task first."); await call("POST", "/tasks", { title: title.value.trim(), dueOn: due.value || null }); toast("Task added."); open("tasks"); }); } }, field("New task", title), field("By (optional)", due), el("button", { type: "submit" }, "Add task")), out),
    card(el("h2", {}, tasks.length ? "To do" : "Nothing to do"), tasks.length > 0 ? el("ul", { className: "list" }, tasks.map((t) => { const err = el("div"), li = el("li", {}, el("label", { className: "check" }, el("input", { type: "checkbox", onchange: (e) => { const box = e.target; busy(box, err, async () => { await call("PATCH", `/tasks/${t.id}/status`, { status: "DONE" }); li.remove(); toast("Done."); }).then(() => { box.checked = false; }); } }), el("span", {}, el("h3", {}, t.title), el("span", { className: t.dueOn && t.dueOn < today() ? "error" : "muted" }, [t.dueOn && `${t.dueOn < today() ? "Late, was due" : "Due"} ${new Date(`${t.dueOn}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`, t.createdByName && `from ${t.createdByName}`].filter(Boolean).join(", ")))), err); return li; })) : el("p", { className: "muted" }, "Tasks from the office appear here too."))];
}

// ── More, settings ─────────────────────────────────────────────────────────
async function showMore() {
  const tile = (name, label, go) => el("button", { type: "button", className: "tile", onclick: go }, icon(name), label);
  const links = ADMIN ? [["New enquiry", "/enquiries?screen=enquiry.new"], ["Admit student", "/students?screen=new-student"], ["Collect a fee", "/fees"], ["New visitor", "/visitors?screen=visitor.new"], ["New notice", "/notices?screen=notice.new"], ["Timetable", "/schedule"], ["Student Care", "/student-care"], ["File requests", "/almira?view=REQUESTS"], ["Inbox", "/chat"]] : [["Timetable", "/schedule"], ["Syllabus", "/course-plans"], ["Tests", "/exercises"], ["Student Care", "/student-care"], ["Subjects", "/courses"], ["Class tools", "/tools"], ["Leave", "/leave"], ["Salary", "/earnings"], ["Inbox", "/chat"]];
  return [el("h2", {}, "In this panel"), el("div", { className: "grid" }, !ADMIN && tile("doubts", "Doubts", () => open("doubts")), !ADMIN && tile("quiz", "Questions", () => open("quiz")), !ADMIN && tile("plan", "Plan", () => open("plan")), tile("tasks", "Tasks", () => open("tasks")), tile("settings", "Settings", () => open("settings"))),
    el("h2", {}, "In the portal"), el("div", { className: "grid" }, links.map(([t, p]) => tile("portal", t, () => openPortal(p))))];
}
async function showSettings() {
  const now = await settings(), everywhere = await allPages(), allowed = await chrome.permissions.contains({ origins: MEETINGS }), keys = await chrome.commands.getAll();
  const tick = (label, help, checked, onchange) => el("label", { className: "check" }, el("input", { type: "checkbox", checked, onchange }), el("span", {}, el("h3", {}, label), el("span", { className: "muted" }, help)));
  const save = (name) => async (e) => { await chrome.storage.local.set({ [name]: e.target.checked }); toast("Saved."); };
  const key = (name) => keys.find((k) => k.name === name)?.shortcut || "not set";
  return [card(el("h2", {}, "While you teach"), el("p", {}, "When a live class is open in any window, this panel closes, the right-click menu goes away and nothing pops up. It comes back when you leave the class. The board stays, because students are meant to see it."),
      tick("Also during Google Meet and Zoom in the browser", everywhere ? "On, because every page is allowed below." : "Chrome asks for your permission first.", allowed, async (e) => { const box = e.target; box.checked = box.checked ? await chrome.permissions.request({ origins: MEETINGS }) : !(await chrome.permissions.remove({ origins: MEETINGS })); toast("Saved."); }),
      el("p", { className: "muted" }, `Recording with another program? No extension can see that. Press Hide first, or ${key("hide-now")}.`)),
    card(el("h2", {}, "Web pages"), tick("Work on every page without clicking the icon", "For writing on pages, Ask AI and favourites. Chrome will say the plugin can read all websites. It still reads a page only when you press a button.", everywhere, async (e) => { const box = e.target; box.checked = box.checked ? await allowPages() : !(await chrome.permissions.remove({ origins: ["<all_urls>"] })); open("settings"); toast("Saved."); })),
    card(el("h2", {}, "Reminders"), !ADMIN && tick("Tell me 10 minutes before a class", "A notification from Chrome.", now.reminders, save("reminders")), tick(ADMIN ? "Show how much is waiting" : "Show how many doubts are waiting", ADMIN ? "New registrations, enquiries and leave requests, as a number on the toolbar icon." : "A number on the toolbar icon.", now.badge, save("badge"))),
    card(el("h2", {}, "Shortcuts"), el("p", {}, `Open the panel: ${key("_execute_action")}`), el("p", {}, `Hide it now: ${key("hide-now")}`), el("p", {}, `Board: ${key("board")}`), el("p", {}, `Write on a page: ${key("write")}`), button("Change shortcuts", () => chrome.tabs.create({ url: "chrome://extensions/shortcuts" }), true))];
}

const TABS = { today: ["Today", showToday], browser: ["Browser", showBrowser], board: ["Board", showBoard], ask: ["Ask AI", showAsk], almira: ["Almira", showAlmira], more: ["More", showMore] };
const INSIDE = { ...(ADMIN ? {} : { doubts: showDoubts, quiz: showQuiz, plan: showPlan }), tasks: showTasks, settings: showSettings }; // opened from More
let turn = 0;
async function open(id, handoff) {
  watchTab = null;
  const mine = ++turn, tab = TABS[id] ? id : "more";
  for (const b of $("nav").children) b.setAttribute("aria-selected", String(b.dataset.id === tab));
  view.replaceChildren(el("p", { className: "muted", role: "status" }, "Loading...")); view.scrollTop = 0;
  let kids; try { kids = await (TABS[id]?.[1] ?? INSIDE[id])(handoff); } catch (err) { kids = [card(problem(err))]; }
  if (mine === turn) view.replaceChildren(...(tab === id ? [] : [button("Back", () => open("more"), true)]), ...kids.filter(Boolean)); // a slower earlier tab must not replace this one
}

/** Goes blank at once, then closes. Nothing is drawn before we know that no class is open. */
const vanish = () => { document.body.hidden = true; window.close(); };
const hideNow = () => { document.body.hidden = true; chrome.storage.session.set({ hidden: true }); };
chrome.storage.session.onChanged.addListener((c) => {
  if (c.teaching?.newValue || c.hidden?.newValue) return vanish();
  if ((c.teaching || c.hidden) && document.body.hidden) return location.reload(); // where the browser kept the panel open
  if (c.handoff?.newValue && !document.body.hidden) takeHandoff();
});
async function takeHandoff() {
  const { handoff } = await chrome.storage.session.get("handoff");
  if (!handoff) return false;
  await chrome.storage.session.remove("handoff");
  open({ page: "almira", link: "almira", clip: "almira" }[handoff.action] ?? handoff.action, handoff); return true;
}

if (await teachingNow()) vanish();
else {
  $("nav").append(...Object.entries(TABS).map(([id, [label]]) => { const b = el("button", { type: "button", role: "tab", onclick: () => open(id) }, icon(id), label); b.dataset.id = id; return b; }));
  $("#tools").append(el("button", { type: "button", title: "Hide the panel until you click the toolbar icon", onclick: hideNow }, icon("hide"), "Hide"));
  document.title = $("h1").textContent = NAME;
  $("#who").textContent = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
  document.body.hidden = false;
  if (!(await takeHandoff())) open("today");
}
