// The drawing engine, used by the board (board.html) and for writing on a web page (write.js).
// A plain script, not a module: Chrome can only put plain scripts into a page.
(() => {
  if (globalThis.SrccDraw) return;
  const TOOLS = { pen: ["Pen", "M4 20l1-5L16 4l4 4L9 19zM14 6l4 4"], marker: ["Highlighter", "M9 15l-3 3v2h4l1-3M9 15l8-11 4 3-10 10zM4 22h16"], line: ["Line", "M5 19L19 5"], arrow: ["Arrow", "M5 19L19 5M10 5h9v9"], box: ["Rectangle", "M4 6h16v12H4z"], oval: ["Circle", "M12 5c5 0 9 3 9 7s-4 7-9 7-9-3-9-7 4-7 9-7z"], text: ["Text", "M5 6V4h14v2M12 4v16M9 20h6"], eraser: ["Eraser", "M8 20l-5-5L14 4l6 6L10 20zM8 9l7 7M10 20h10"], laser: ["Pointer that fades", "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 2v3M12 19v3M2 12h3M19 12h3"] };
  const ACTIONS = { undo: ["Undo", "M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-3"], redo: ["Redo", "M15 7l5 5-5 5M20 12H9a5 5 0 0 0 0 10h3"], clear: ["Clear all", "M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"] };
  const COLOURS = { ink: "Dark", "#d92d20": "Red", "#1d6fe0": "Blue", "#07875a": "Green", "#f87b1b": "Orange", "#8a3ffc": "Purple" }, SIZES = [["Thin", 3], ["Medium", 6], ["Thick", 12]];
  const CSS = `.bar{display:flex;flex-wrap:wrap;align-items:center;gap:4px;font:14px/1.3 Roboto,system-ui,sans-serif}
.bar button{all:unset;box-sizing:border-box;display:grid;place-items:center;min-width:36px;height:36px;padding:0 6px;border-radius:8px;color:#fff;cursor:pointer;font:600 13px/1 Roboto,system-ui,sans-serif;text-align:center}
.bar button:hover{background:#ffffff26}.bar button[aria-pressed=true]{background:#f87b1b}.bar button:focus-visible{outline:2px solid #fff;outline-offset:1px}.bar button:disabled{opacity:.4;cursor:default}
.bar svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
.bar i{width:1px;height:24px;background:#ffffff40;margin:0 4px}.bar .dot{display:block;border-radius:50%;box-sizing:border-box}
.bar button.colour{min-width:30px;padding:0}.bar .colour .dot{width:20px;height:20px;border:2px solid #fff}.bar button.colour[aria-pressed=true]{background:#fff}.bar .colour[aria-pressed=true] .dot{border-color:#11224e}`;
  const svg = (d) => { const NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", d); s.append(p); return s; };
  const near = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(px - ax - t * dx, py - ay - t * dy); };
  const fontOf = (w) => 16 + w * 4, FONT = "Roboto, system-ui, sans-serif";

  class SrccDraw {
    /** `view()` gives { k, x, y }: how drawing units become screen pixels. `paper(ctx)` draws what is underneath. */
    constructor({ canvas, view = () => ({ k: 1, x: 0, y: 0 }), paper, onChange = () => {}, ink = () => "#11224e" }) {
      Object.assign(this, { canvas, view, paper, onChange, ink, items: [], past: [], future: [], tool: "pen", colour: "ink", width: 6, images: new Map(), trail: [], live: null });
      this.kept = document.createElement("canvas");
      canvas.style.touchAction = "none";
      canvas.addEventListener("pointerdown", (e) => this.down(e));
      canvas.addEventListener("pointermove", (e) => this.move(e));
      canvas.addEventListener("pointerup", (e) => this.up(e));
      canvas.addEventListener("pointercancel", () => this.cancel());
    }
    size(w, h) { const r = devicePixelRatio || 1; for (const c of [this.canvas, this.kept]) { c.width = Math.round(w * r); c.height = Math.round(h * r); } this.canvas.style.width = `${w}px`; this.canvas.style.height = `${h}px`; this.redraw(); }
    load(items) { this.finishText(); this.cancel(); this.items = items; this.past = []; this.future = []; this.redraw(); }
    /** Every change replaces the list, so undo only has to remember lists. */
    set(items) { this.past.push(this.items); if (this.past.length > 200) this.past.shift(); this.future = []; this.items = items; this.changed(); }
    changed() { this.redraw(); this.onChange(this.items); }
    undo() { this.finishText(); if (!this.past.length) return; this.future.push(this.items); this.items = this.past.pop(); this.changed(); }
    redo() { this.finishText(); if (!this.future.length) return; this.past.push(this.items); this.items = this.future.pop(); this.changed(); }
    clear() { this.finishText(); if (this.items.length) this.set([]); }

    at(e) { const b = this.canvas.getBoundingClientRect(), v = this.view(); return [Math.round(((e.clientX - b.left - v.x) / v.k) * 10) / 10, Math.round(((e.clientY - b.top - v.y) / v.k) * 10) / 10]; }
    down(e) {
      if (e.button !== 0 || this.live) return;
      if (this.editor) { e.preventDefault(); return this.finishText(); }
      e.preventDefault(); const [x, y] = this.at(e);
      if (this.tool === "text") return this.write(x, y);
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
      if (this.tool === "eraser") { this.live = { t: "eraser", from: this.items }; return this.rub(x, y); }
      if (this.tool === "laser") { this.live = { t: "laser" }; return this.glow(x, y); }
      this.live = { t: this.tool, c: this.colour, w: this.width, p: ["pen", "marker"].includes(this.tool) ? [x, y] : [x, y, x, y] }; this.paint();
    }
    move(e) {
      const l = this.live; if (!l) return;
      const all = e.getCoalescedEvents?.() ?? []; for (const s of all.length ? all : [e]) {
        let [x, y] = this.at(s);
        if (l.t === "eraser") this.rub(x, y); else if (l.t === "laser") this.glow(x, y);
        else if (l.t === "pen" || l.t === "marker") { if (Math.hypot(x - l.p.at(-2), y - l.p.at(-1)) > 0.8) l.p.push(x, y); }
        else { // Shift keeps lines straight and shapes even
          if (e.shiftKey) { const dx = x - l.p[0], dy = y - l.p[1]; if (l.t === "line" || l.t === "arrow") { if (Math.abs(dx) > Math.abs(dy)) y = l.p[1]; else x = l.p[0]; } else { const m = Math.max(Math.abs(dx), Math.abs(dy)); x = l.p[0] + m * Math.sign(dx || 1); y = l.p[1] + m * Math.sign(dy || 1); } }
          l.p[2] = x; l.p[3] = y;
        }
      }
      if (l.p) this.soon();
    }
    up() {
      const l = this.live; if (!l) return; this.live = null;
      if (l.t === "eraser") { if (l.from !== this.items) { const now = this.items; this.items = l.from; this.set(now); } return; }
      if (l.t === "laser") return;
      if (!["pen", "marker"].includes(l.t) && Math.hypot(l.p[2] - l.p[0], l.p[3] - l.p[1]) < 4) return this.paint(); // a click, not a shape
      this.set([...this.items, l]);
    }
    cancel() { const l = this.live; this.live = null; if (l?.from) this.items = l.from; if (l) this.redraw(); }
    soon() { this.frame ??= requestAnimationFrame(() => { this.frame = null; this.paint(); }); }

    rub(x, y) { const r = 12 / this.view().k, left = this.items.filter((i) => !this.hit(i, x, y, r)); if (left.length !== this.items.length) { this.items = left; this.redraw(); } }
    hit(i, x, y, r) {
      const p = i.p, d = r + (i.w || 0) / 2;
      if (i.t === "img") return false; // pictures are taken off with Undo or Clear, not by rubbing
      if (i.t === "text") return x > p[0] - r && x < p[0] + i.wide + r && y > p[1] - r && y < p[1] + i.high + r;
      if (i.t === "box") return [[0, 1, 2, 1], [2, 1, 2, 3], [2, 3, 0, 3], [0, 3, 0, 1]].some(([a, b, c, e]) => near(x, y, p[a], p[b], p[c], p[e]) < d);
      if (i.t === "oval") { const a = Math.abs(p[2] - p[0]) / 2 || 1, b = Math.abs(p[3] - p[1]) / 2 || 1; return Math.abs(Math.hypot((x - (p[0] + p[2]) / 2) / a, (y - (p[1] + p[3]) / 2) / b) - 1) * Math.min(a, b) < d; }
      if (p.length === 2) return Math.hypot(x - p[0], y - p[1]) < d;
      for (let n = 0; n + 3 < p.length; n += 2) if (near(x, y, p[n], p[n + 1], p[n + 2], p[n + 3]) < d) return true;
      return false;
    }
    glow(x, y) { this.trail.push([x, y, performance.now()]); this.fade ??= requestAnimationFrame(() => this.fading()); }
    fading() { const now = performance.now(); this.trail = this.trail.filter((p) => now - p[2] < 700); this.fade = this.trail.length ? requestAnimationFrame(() => this.fading()) : null; this.paint(); }

    write(x, y) {
      const v = this.view(), b = this.canvas.getBoundingClientRect(), size = fontOf(this.width), box = document.createElement("textarea"), item = { t: "text", c: this.colour, w: this.width, p: [x, y] };
      Object.assign(box.style, { position: "fixed", left: `${b.left + v.x + x * v.k - 5}px`, top: `${b.top + v.y + y * v.k - 5}px`, font: `600 ${size * v.k}px/1.3 ${FONT}`, color: this.paint1(item.c), background: "transparent", caretColor: this.paint1(item.c), border: "2px dashed #f87b1b", borderRadius: "4px", padding: "3px", margin: "0", outline: "none", resize: "none", overflow: "hidden", whiteSpace: "pre", minWidth: "160px", height: `${size * v.k * 1.3 + 10}px`, zIndex: "5" });
      box.setAttribute("aria-label", "Text on the board"); box.maxLength = 2000;
      box.addEventListener("input", () => { box.style.height = "0"; box.style.height = `${box.scrollHeight + 4}px`; box.style.width = "0"; box.style.width = `${box.scrollWidth + 12}px`; });
      box.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") { box.value = ""; this.finishText(); } else if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); this.finishText(); } });
      box.addEventListener("blur", () => this.finishText());
      this.editor = { box, item }; this.canvas.parentNode.append(box); box.focus();
    }
    finishText() {
      const ed = this.editor; if (!ed) return; this.editor = null; const s = ed.box.value.trimEnd(); ed.box.remove(); if (!s.trim()) return;
      const g = this.canvas.getContext("2d"), size = fontOf(ed.item.w), lines = s.split("\n"); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.font = `600 ${size}px ${FONT}`; const wide = Math.max(...lines.map((l) => g.measureText(l).width)); g.restore();
      this.set([...this.items, { ...ed.item, s, wide, high: lines.length * size * 1.3 }]);
    }

    paint1(c) { return c === "ink" ? this.ink() : c; }
    draw(g, i) {
      const p = i.p; g.save(); g.strokeStyle = g.fillStyle = this.paint1(i.c); g.lineWidth = i.w; g.lineCap = g.lineJoin = "round";
      if (i.t === "marker") { g.globalAlpha = 0.35; g.lineWidth = i.w * 4; if (i.c === "ink") g.strokeStyle = g.fillStyle = "#ffd400"; }
      if (i.t === "pen" || i.t === "marker") {
        if (p.length === 2) { g.beginPath(); g.arc(p[0], p[1], g.lineWidth / 2, 0, 7); g.fill(); }
        else { g.beginPath(); g.moveTo(p[0], p[1]); for (let n = 2; n < p.length - 2; n += 2) g.quadraticCurveTo(p[n], p[n + 1], (p[n] + p[n + 2]) / 2, (p[n + 1] + p[n + 3]) / 2); g.lineTo(p.at(-2), p.at(-1)); g.stroke(); }
      } else if (i.t === "line" || i.t === "arrow") {
        g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]);
        if (i.t === "arrow") { const a = Math.atan2(p[3] - p[1], p[2] - p[0]), n = 10 + i.w * 2.5; for (const s of [-0.5, 0.5]) { g.moveTo(p[2], p[3]); g.lineTo(p[2] - n * Math.cos(a + s), p[3] - n * Math.sin(a + s)); } } g.stroke();
      } else if (i.t === "box") g.strokeRect(Math.min(p[0], p[2]), Math.min(p[1], p[3]), Math.abs(p[2] - p[0]), Math.abs(p[3] - p[1]));
      else if (i.t === "oval") { g.beginPath(); g.ellipse((p[0] + p[2]) / 2, (p[1] + p[3]) / 2, Math.abs(p[2] - p[0]) / 2, Math.abs(p[3] - p[1]) / 2, 0, 0, 7); g.stroke(); }
      else if (i.t === "text") { const size = fontOf(i.w); g.font = `600 ${size}px ${FONT}`; g.textBaseline = "top"; i.s.split("\n").forEach((l, n) => g.fillText(l, p[0], p[1] + n * size * 1.3 + size * 0.15)); }
      else if (i.t === "img") { const im = this.picture(i.src); if (im.complete && im.naturalWidth) g.drawImage(im, p[0], p[1], p[2], p[3]); }
      g.restore();
    }
    picture(src) { let im = this.images.get(src); if (!im) { im = new Image(); im.onload = () => this.redraw(); im.src = src; this.images.set(src, im); } return im; }
    /** What is finished is kept as a picture, so a long page of writing stays quick. */
    redraw() {
      const g = this.kept.getContext("2d"), r = devicePixelRatio || 1, v = this.view(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.kept.width, this.kept.height); g.setTransform(r * v.k, 0, 0, r * v.k, r * v.x, r * v.y);
      this.paper?.(g); for (const i of this.items) this.draw(g, i); this.paint();
    }
    paint() {
      const g = this.canvas.getContext("2d"), r = devicePixelRatio || 1, v = this.view(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.canvas.width, this.canvas.height); if (this.kept.width && this.kept.height) g.drawImage(this.kept, 0, 0); g.setTransform(r * v.k, 0, 0, r * v.k, r * v.x, r * v.y);
      if (this.live?.p) this.draw(g, this.live);
      const now = performance.now(); g.fillStyle = "#e5231b"; for (const [x, y, t] of this.trail) { const left = 1 - (now - t) / 700; if (left > 0) { g.globalAlpha = left; g.beginPath(); g.arc(x, y, 3 + 5 * left, 0, 7); g.fill(); } } g.globalAlpha = 1;
    }

    /** The tools, colours and sizes. `sync` is returned on the element, to call after undo from the keyboard. */
    toolbar(extra = []) {
      const bar = document.createElement("div"); bar.className = "bar"; bar.setAttribute("role", "toolbar"); bar.setAttribute("aria-label", "Drawing tools"); const press = [];
      const add = (label, inside, on, isOn, cls = "") => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.title = label; b.setAttribute("aria-label", label); b.append(inside); b.addEventListener("click", () => { on(); bar.sync(); }); if (isOn) press.push([b, isOn]); bar.append(b); return b; };
      const gap = () => bar.append(document.createElement("i")), dot = (size, colour) => { const s = document.createElement("span"); s.className = "dot"; if (size) s.style.width = s.style.height = `${size}px`; s.style.background = colour; return s; };
      for (const [id, label, d, on, isOn] of extra) add(label, svg(d), on, isOn).dataset.id = id;
      for (const [id, [label, d]] of Object.entries(TOOLS)) add(label, svg(d), () => { this.finishText(); this.tool = id; this.onTool?.(); }, () => this.tool === id).dataset.id = id; gap();
      const inks = Object.entries(COLOURS).map(([c, label]) => { const s = dot(0, ""); add(label, s, () => { this.colour = c; if (["eraser", "laser", ""].includes(this.tool)) { this.tool = "pen"; this.onTool?.(); } }, () => this.colour === c, "colour"); return [s, c]; }); gap();
      for (const [label, w] of SIZES) add(label, dot(w + 3, "#fff"), () => { this.width = w; }, () => this.width === w); gap();
      const undo = add(ACTIONS.undo[0], svg(ACTIONS.undo[1]), () => this.undo()), redo = add(ACTIONS.redo[0], svg(ACTIONS.redo[1]), () => this.redo()), clear = add(ACTIONS.clear[0], svg(ACTIONS.clear[1]), () => this.clear());
      bar.sync = () => { for (const [b, isOn] of press) b.setAttribute("aria-pressed", String(isOn())); for (const [s, c] of inks) s.style.background = this.paint1(c); undo.disabled = !this.past.length; redo.disabled = !this.future.length; clear.disabled = !this.items.length; };
      const told = this.onChange; this.onChange = (i) => { told(i); bar.sync(); }; bar.sync(); return bar;
    }
  }
  SrccDraw.CSS = CSS; SrccDraw.svg = svg; globalThis.SrccDraw = SrccDraw;
})();
