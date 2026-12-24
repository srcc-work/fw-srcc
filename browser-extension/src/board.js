import { fileName, pdf, sendFile } from "./files.js";

const W = 1600, H = 900, MAX = 40, $ = (s) => document.querySelector(s), stage = $("#stage"), canvas = $("#canvas");
const sheet = new CSSStyleSheet(); sheet.replaceSync(SrccDraw.CSS); document.adoptedStyleSheets = [sheet];
const PAPERS = { plain: "Plain", ruled: "Ruled lines", grid: "Squares", graph: "Graph axes", journal: "Journal", ledger: "Ledger account", balance: "Balance sheet" };
const blank = (paper = "plain") => ({ paper, items: [] });

let { board } = await chrome.storage.local.get("board");
if (!board?.pages?.length) board = { pages: [blank()], at: 0, dark: false };
const page = () => board.pages[board.at];
let timer; const note = (t) => { $("#note").textContent = t; clearTimeout(timer); timer = setTimeout(() => { $("#note").textContent = ""; }, 5000); };
let later; const keep = async () => { clearTimeout(later); try { await chrome.storage.local.set({ board }); } catch { note("The board is too large to keep. Save it to your Almira, then start a new one."); } };
const soon = () => { clearTimeout(later); later = setTimeout(keep, 400); };

// ── Paper ──────────────────────────────────────────────────────────────────
function paper(g, p = page()) {
  const line = board.dark ? "#ffffff33" : "#c3cbdb", strong = board.dark ? "#ffffffb0" : "#5d6b88"; g.fillStyle = board.dark ? "#16213a" : "#ffffff"; g.fillRect(0, 0, W, H); g.lineWidth = 1.5; g.strokeStyle = line;
  const rule = (...l) => { g.beginPath(); for (const [a, b, c, d] of l) { g.moveTo(a, b); g.lineTo(c, d); } g.stroke(); }, rows = (from, step = 50) => { for (let y = from; y < H; y += step) rule([0, y, W, y]); };
  const heads = (list, y = 62) => { g.fillStyle = strong; g.font = "600 24px Roboto, system-ui, sans-serif"; g.textBaseline = "alphabetic"; for (const [x, t] of list) g.fillText(t, x, y); }, bold = (...l) => { g.strokeStyle = strong; g.lineWidth = 3; rule(...l); g.lineWidth = 1.5; g.strokeStyle = line; };
  if (p.paper === "ruled") rows(100);
  if (p.paper === "grid") { rows(50); for (let x = 50; x < W; x += 50) rule([x, 0, x, H]); }
  if (p.paper === "graph") { rows(50); for (let x = 50; x < W; x += 50) rule([x, 0, x, H]); bold([150, 50, 150, 800], [150, 800, 1550, 800], [138, 68, 150, 50], [162, 68, 150, 50], [1532, 788, 1550, 800], [1532, 812, 1550, 800]); heads([[108, "Y"]], 70); heads([[1540, "X"], [118, "O"]], 838); }
  if (p.paper === "journal") { rows(130); bold([0, 80, W, 80], [180, 30, 180, H], [1080, 30, 1080, H], [1180, 30, 1180, H], [1390, 30, 1390, H]); heads([[40, "Date"], [210, "Particulars"], [1098, "L.F."], [1210, "Debit (₹)"], [1415, "Credit (₹)"]]); }
  if (p.paper === "ledger") { rows(180); bold([0, 130, W, 130], [W / 2, 80, W / 2, H], [130, 80, 130, H], [620, 80, 620, H], [930, 80, 930, H], [1420, 80, 1420, H]); heads([[24, "Dr."], [660, "Account"], [1540, "Cr."]], 52); heads([[30, "Date"], [160, "Particulars"], [650, "₹"], [830, "Date"], [960, "Particulars"], [1450, "₹"]], 114); }
  if (p.paper === "balance") { rows(180); bold([0, 130, W, 130], [W / 2, 80, W / 2, H], [600, 80, 600, H], [1400, 80, 1400, H]); heads([[560, "Balance sheet as at"]], 52); heads([[30, "Liabilities"], [630, "₹"], [830, "Assets"], [1430, "₹"]], 114); }
}

const draw = new SrccDraw({ canvas, paper, view: () => ({ k: canvas.clientWidth / W || 1, x: 0, y: 0 }), ink: () => (board.dark ? "#ffffff" : "#11224e"), onChange: (items) => { page().items = items; soon(); } });
const bar = draw.toolbar(); $("#tools").append(bar);
function fit() { const k = Math.min((stage.clientWidth - 16) / W, (stage.clientHeight - 16) / H), w = Math.max(200, Math.floor(W * k)), h = Math.floor((w * H) / W); canvas.style.left = `${(stage.clientWidth - w) / 2}px`; canvas.style.top = `${(stage.clientHeight - h) / 2}px`; canvas.style.width = `${w}px`; draw.finishText(); draw.size(w, h); }
new ResizeObserver(fit).observe(stage);

// ── Pages, paper, saving ───────────────────────────────────────────────────
const button = (label, on, text) => { const b = document.createElement("button"); b.type = "button"; b.title = label; b.setAttribute("aria-label", label); b.append(text ?? label); b.addEventListener("click", on); return b; };
const ask = (title, text, yes) => new Promise((done) => { const d = $("#ask"); d.querySelector("h2").textContent = title; d.querySelector("p").textContent = text; d.querySelector("button[value=yes]").textContent = yes; d.returnValue = "no"; d.addEventListener("close", () => done(d.returnValue === "yes"), { once: true }); d.showModal(); });
const count = Object.assign(document.createElement("span"), { id: "count" });
function go(n) { draw.finishText(); board.at = Math.max(0, Math.min(board.pages.length - 1, n)); show(); keep(); }
function addPage(p = blank(page().paper)) { if (board.pages.length >= MAX) return note(`A board holds ${MAX} pages. Save it, then start a new one.`); draw.finishText(); board.pages.splice(board.at + 1, 0, p); go(board.at + 1); }
const back = button("Previous page", () => go(board.at - 1), SrccDraw.svg("M15 5l-7 7 7 7")), next = button("Next page", () => go(board.at + 1), SrccDraw.svg("M9 5l7 7-7 7"));
const off = button("Delete this page", async () => { draw.finishText(); if (page().items.length && !(await ask("Delete this page?", "What is on it will be gone.", "Delete page"))) return; board.pages.splice(board.at, 1); if (!board.pages.length) board.pages.push(blank()); go(board.at); }, SrccDraw.svg("M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"));
$("#pages").append(back, count, next, button("Add a page", () => addPage(), SrccDraw.svg("M12 5v14M5 12h14")), off);
const pick = document.createElement("select"); for (const [v, t] of Object.entries(PAPERS)) pick.add(new Option(t, v)); pick.addEventListener("change", () => { page().paper = pick.value; draw.redraw(); keep(); pick.blur(); });
const label = document.createElement("label"); label.append("Paper", pick); const dark = button("Dark board", () => { board.dark = !board.dark; show(); keep(); }); $("#paper").append(label, dark);
function show() { draw.load(page().items); pick.value = page().paper; dark.setAttribute("aria-pressed", String(board.dark)); count.textContent = `Page ${board.at + 1} of ${board.pages.length}`; back.disabled = board.at === 0; next.disabled = board.at === board.pages.length - 1; bar.sync(); }

async function make() {
  draw.finishText(); const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"), out = [];
  for (const p of board.pages) { await Promise.all(p.items.filter((i) => i.t === "img").map((i) => draw.picture(i.src).decode().catch(() => {}))); paper(g, p); for (const i of p.items) draw.draw(g, i); const b = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.92)); out.push({ width: W, height: H, data: new Uint8Array(await b.arrayBuffer()) }); }
  return pdf(out, 960, 540);
}
const named = () => fileName(`Board ${new Date().toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).replace(/:/g, ".")}`, "pdf");
const working = (b, text, work) => async () => { const was = b.textContent; b.disabled = true; b.textContent = text; try { await work(); } catch (err) { note(err.message); } finally { b.disabled = false; b.textContent = was; } };
const fresh = button("New board", async () => { if (board.pages.some((p) => p.items.length) && !(await ask("Start a new board?", "All pages are cleared. Save the board to your Almira first if you need it.", "New board"))) return; board = { pages: [blank()], at: 0, dark: board.dark }; go(0); });
const full = button("Full screen", () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()));
const load = button("Download PDF", () => {}), save = button("Save to Almira", () => {});
load.addEventListener("click", working(load, "Making PDF...", async () => { const url = URL.createObjectURL(await make()); Object.assign(document.createElement("a"), { href: url, download: named() }).click(); setTimeout(() => URL.revokeObjectURL(url), 10000); }));
save.addEventListener("click", working(save, "Saving...", async () => { await sendFile(await make(), named()); note("Saved to your Almira as a PDF."); }));
$("#keep").append(fresh, full, load, save);

// ── Pictures: pasted, or a web page sent from the panel ─────────────────────
/** Made smaller where needed, so the board stays light. */
async function addPicture(src, onNewPage) {
  const im = new Image(); im.src = src; await im.decode(); const k = Math.min(1, W / im.naturalWidth, H / im.naturalHeight), w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k), c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(im, 0, 0, w, h); const item = { t: "img", c: "ink", w: 0, p: [Math.round((W - w) / 2), Math.round((H - h) / 2), w, h], src: c.toDataURL("image/jpeg", 0.88) };
  if (onNewPage && page().items.length) { const before = board.pages.length; addPage(blank()); if (board.pages.length === before) return; }
  draw.set([...draw.items, item]);
}
addEventListener("paste", (e) => { if (draw.editor) return; const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/")); if (!f) return; e.preventDefault(); const url = URL.createObjectURL(f); addPicture(url).catch(() => note("This picture could not be added.")).finally(() => URL.revokeObjectURL(url)); });
async function takePicture() { const { boardPicture } = await chrome.storage.local.get("boardPicture"); if (!boardPicture) return; await chrome.storage.local.remove("boardPicture"); await addPicture(boardPicture, true).catch(() => note("This page could not be put on the board.")); }
chrome.storage.local.onChanged.addListener((c) => { if (c.boardPicture?.newValue) takePicture(); });

addEventListener("keydown", (e) => {
  if (draw.editor || $("#ask").open || e.target.closest?.("select")) return;
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && k === "z") e.shiftKey ? draw.redo() : draw.undo(); else if (mod && k === "y") draw.redo(); else if (mod || e.altKey) return;
  else if (k === "arrowright" || k === "pagedown") go(board.at + 1); else if (k === "arrowleft" || k === "pageup") go(board.at - 1);
  else { const t = { p: "pen", h: "marker", l: "line", a: "arrow", r: "box", o: "oval", t: "text", e: "eraser", f: "laser" }[k]; if (!t) return; draw.tool = t; }
  e.preventDefault(); bar.sync();
});
addEventListener("pagehide", keep); document.addEventListener("visibilitychange", () => { if (document.hidden) { draw.finishText(); keep(); } });
fit(); show(); await takePicture();
