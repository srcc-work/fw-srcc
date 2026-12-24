import { call, SignInError } from "./api.js";
import { PORTAL } from "./config.js";

const $ = (s) => document.querySelector(s), view = $("#view");
/** Builds an element. Text is always set as text, never as HTML. */
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k.startsWith("on") ? n.addEventListener(k.slice(2), v) : k in n && k !== "list" ? (n[k] = v) : n.setAttribute(k, v);
  n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return n;
}
const button = (text, onclick, plain) => el("button", { type: "button", className: plain ? "plain" : "", onclick }, text);
const field = (label, input) => el("label", {}, label, input);
const select = (options, value) => { const s = el("select", {}, options.map(([v, t]) => el("option", { value: v }, t))); if (value !== undefined) s.value = value; return s; };
const openPortal = (path = "/") => chrome.tabs.create({ url: PORTAL + path });
let timer; const toast = (t) => { $("#toast").textContent = t; clearTimeout(timer); timer = setTimeout(() => ($("#toast").textContent = ""), 4000); };
const today = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10); // India date

function problem(err) {
  if (err instanceof SignInError) return el("div", {}, el("p", {}, err.message), el("p", { className: "muted" }, "Then come back and open this again."), button("Open teacher portal", () => openPortal()));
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
  } catch (err) { throw new Error(/access|permission|gallery|chrome:/i.test(err.message) ? "Click the SRCC icon in the toolbar while on this page, then try again. Some browser pages cannot be read." : err.message); }
}
let batchCache; const batches = async () => (batchCache ??= (await call("GET", "/teacher/batches")).batches);
const batchSelect = async () => select((await batches()).map((b) => [b.id, b.name]));

// ── Today: classes and attendance ──────────────────────────────────────────
async function showToday() {
  const { classes } = await call("GET", "/teacher/dashboard-data");
  const mine = (classes || []).filter((c) => c.scheduledDate === today()).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const links = [["Timetable", "/schedule"], ["Syllabus", "/course-plans"], ["Tests", "/exercises"], ["Subjects", "/courses"], ["Class tools", "/tools"], ["Leave", "/leave"], ["Salary", "/earnings"], ["Inbox", "/chat"]];
  return [
    el("h2", {}, "Today's classes"),
    mine.length === 0 ? el("p", { className: "muted" }, "No classes today.") : el("ul", { className: "list" }, mine.map((c) => {
      const out = el("div"), offline = c.mode === "OFFLINE", id = c.classId || c.id;
      return el("li", {}, el("h3", {}, c.title), el("p", { className: "muted" }, [`${c.startTime.slice(0, 5)} to ${c.endTime.slice(0, 5)}`, c.subject, offline ? c.roomName || "Classroom" : "Online", c.status === "COMPLETED" && "Done"].filter(Boolean).join(", ")),
        el("div", { className: "row" }, !offline && c.status !== "COMPLETED" && button("Open class", () => openPortal(`/classroom/${id}`)), button("Attendance", (e) => busy(e.target, out, () => showAttendance(id, out)), true)), out);
    })),
    el("h2", {}, "Open in the portal"), el("div", { className: "row" }, links.map(([t, p]) => button(t, () => openPortal(p), true))),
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
  out.replaceChildren(el("div", { style: "display:grid;gap:8px" }, picks.map(([s, p]) => field(s.fullName, p)), el("div", { className: "row" }, button("Mark the rest present", () => picks.forEach(([, p]) => { p.value ||= "PRESENT"; }), true), save), msg));
}

// ── Search ─────────────────────────────────────────────────────────────────
async function showSearch() {
  const q = el("input", { type: "search", placeholder: "For example: GST input credit rules" }), where = select([["", "All websites"], ["site:ncert.nic.in", "NCERT"], ["site:cbse.gov.in", "CBSE"], ["site:icai.org", "ICAI"], ["site:youtube.com", "YouTube"], ["filetype:pdf", "PDF files"]]), out = el("div");
  const go = (text) => chrome.search.query({ text: `${text} ${where.value}`.trim(), disposition: "NEW_TAB" });
  const form = el("form", { style: "display:grid;gap:12px", onsubmit: (e) => { e.preventDefault(); if (q.value.trim()) go(q.value.trim()); } }, field("Search the web", q), field("Look in", where),
    el("div", { className: "row" }, el("button", { type: "submit" }, "Search"), button("Search selected text", (e) => busy(e.target, out, async () => { go((await pageText(true)).slice(0, 300)); out.replaceChildren(); }), true)));
  return [form, el("p", { className: "muted" }, "Results open in a new tab with your browser's own search engine. To ask AI about a result, open it and use Ask AI."), out];
}

// ── Ask AI ─────────────────────────────────────────────────────────────────
async function showAsk(handoff) {
  const task = select([["ASK", "Answer my question"], ["EXPLAIN", "Explain simply"], ["SUMMARISE", "Make short notes"], ["LESSON_PLAN", "Write a lesson plan"], ["ANSWER_DOUBT", "Answer a student's doubt"]], handoff ? "EXPLAIN" : "ASK");
  const prompt = el("textarea", { maxLength: 4000, placeholder: "Type your question" }), source = el("textarea", { value: handoff?.text ?? "", maxLength: 20000, placeholder: "Optional" }), note = el("div"), out = el("div", { "aria-live": "polite" });
  const fill = (only) => (e) => busy(e.target, note, async () => { source.value = await pageText(only); note.replaceChildren(); });
  return [
    field("What do you need?", task), field("Your question", prompt), field("Text to use", source),
    el("div", { className: "row" }, button("Use selected text", fill(true), true), button("Use this page", fill(false), true)), note,
    button("Ask", (e) => busy(e.target, out, async () => {
      const { answer } = await call("POST", "/teacher/ai/ask", { task: task.value, prompt: prompt.value, context: source.value }, 180000);
      out.replaceChildren(el("div", { style: "display:grid;gap:8px" }, el("p", { className: "answer" }, answer), el("div", { className: "row" }, button("Copy", async () => { await navigator.clipboard.writeText(answer); toast("Copied."); }, true), button("Save to plan", () => open("plan", { text: answer, title: prompt.value }), true)), el("p", { className: "muted" }, "Check the answer before you use it: AI makes mistakes.")));
    }, "Thinking...")),
    el("p", { className: "muted" }, "Your question and the text above are sent to OpenAI. Leave out students' personal details."), out,
  ];
}

// ── Questions ──────────────────────────────────────────────────────────────
async function showQuiz(handoff) {
  const text = el("textarea", { value: handoff?.text ?? "", maxLength: 60000, style: "min-height:120px" }), n = (v) => el("input", { type: "number", min: 0, max: 40, value: v }), easy = n(3), medium = n(3), hard = n(1), note = el("div"), out = el("div");
  return [
    field("Text to make questions from", text), el("div", { className: "row" }, button("Use selected text", (e) => busy(e.target, note, async () => { text.value = await pageText(true); note.replaceChildren(); }), true), button("Use a PDF instead", () => openPortal("/exercises"), true)), note,
    el("div", { className: "row" }, field("Easy", easy), field("Medium", medium), field("Hard", hard)),
    button("Make questions", (e) => busy(e.target, out, async () => {
      const body = new FormData(); body.set("text", text.value); body.set("easy", easy.value || "0"); body.set("medium", medium.value || "0"); body.set("hard", hard.value || "0");
      const { questions } = await call("POST", "/teacher/exams/generate-questions", body, 180000);
      const keep = questions.map((q) => [q, el("input", { type: "checkbox", checked: true })]), title = el("input", { value: (handoff?.title || "New test").slice(0, 80) }), batch = await batchSelect(), msg = el("div");
      out.replaceChildren(el("div", { style: "display:grid;gap:12px" }, el("p", {}, "Check every answer before you save."),
        el("ul", { className: "list" }, keep.map(([q, c]) => el("li", {}, el("label", { className: "check" }, c, el("span", {}, q.text)), el("p", { className: "muted" }, `${{ EASY: "Easy", MEDIUM: "Medium", HARD: "Hard" }[q.difficulty]}. Options: ${q.options.join("; ")}`), el("p", {}, `Answer: ${q.correctAnswer}`)))),
        field("Test name", title), field("Batch", batch),
        button("Save as a draft test", (ev) => busy(ev.target, msg, async () => {
          const points = { EASY: 1, MEDIUM: 2, HARD: 3 }, use = keep.filter(([, c]) => c.checked).map(([{ answerInSource, ...q }], i) => ({ ...q, qId: i + 1, type: "mcq", points: points[q.difficulty] }));
          if (use.length === 0) throw new Error("Choose at least one question.");
          await call("POST", "/teacher/exams/create", { batchId: batch.value, title: title.value.trim(), maxScore: use.reduce((s, q) => s + q.points, 0), category: (await batches()).find((b) => b.id === batch.value)?.subject || "General", durationMinutes: Math.max(10, use.length * 2), questions: use });
          msg.replaceChildren(el("p", {}, "Saved as a draft. Publish it from the portal."), button("Open tests", () => openPortal("/exercises"), true));
        })), msg));
    }, "Writing questions. This can take a minute.")), out,
  ];
}

// ── Doubts ─────────────────────────────────────────────────────────────────
async function showDoubts() {
  const { doubts } = await call("GET", "/teacher/doubts"), open_ = doubts.filter((d) => d.status === "NEW" || d.status === "IN_PROGRESS");
  if (open_.length === 0) return [el("p", { className: "muted" }, "No doubts are waiting for you.")];
  return [el("h2", {}, `${open_.length} waiting`), el("ul", { className: "list" }, open_.map((d) => {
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
  }))];
}

// ── Plan ───────────────────────────────────────────────────────────────────
async function showPlan(handoff) {
  const batch = await batchSelect(), title = el("input", { value: (handoff?.title ?? "").slice(0, 120), maxLength: 200 }), date = el("input", { type: "date", value: today() }), details = el("textarea", { value: [handoff?.text, handoff?.url].filter(Boolean).join("\n\n").slice(0, 5000), maxLength: 5000, style: "min-height:140px" }), out = el("div");
  return [field("Batch", batch), field("What will you teach?", title), field("Date", date), field("Notes", details),
    el("div", { className: "row" }, button("Save to plan", (e) => busy(e.target, out, async () => {
      if (!title.value.trim()) throw new Error("Write what you will teach.");
      await call("POST", "/teacher/plans", { batchId: batch.value, scope: "DAILY", title: title.value.trim(), details: details.value, startDate: date.value, endDate: date.value }); out.replaceChildren(); toast("Saved to your teaching plan.");
    })), button("Open my plan", () => openPortal("/planner"), true)), out];
}

const TABS = { today: ["Today", showToday], search: ["Search", showSearch], ask: ["Ask AI", showAsk], quiz: ["Questions", showQuiz], doubts: ["Doubts", showDoubts], plan: ["Plan", showPlan] };
let turn = 0;
async function open(id, handoff) {
  const mine = ++turn;
  for (const b of $("nav").children) b.setAttribute("aria-selected", String(b.dataset.id === id));
  view.replaceChildren(el("p", { className: "muted", role: "status" }, "Loading..."));
  let kids; try { kids = await TABS[id][1](handoff); } catch (err) { kids = [problem(err)]; }
  if (mine === turn) view.replaceChildren(...kids); // a slower earlier tab must not replace this one
}
$("nav").append(...Object.entries(TABS).map(([id, [label]]) => { const b = el("button", { type: "button", role: "tab", onclick: () => open(id) }, label); b.dataset.id = id; return b; }));

async function takeHandoff() {
  const { handoff } = await chrome.storage.session.get("handoff");
  if (!handoff) return false;
  await chrome.storage.session.remove("handoff");
  open(handoff.action, handoff); return true;
}
chrome.storage.session.onChanged.addListener((c) => { if (c.handoff?.newValue) takeHandoff(); });
if (!(await takeHandoff())) open("today");
