// Writing on the open web page. Put into the page by background.js; asked for twice, it goes away again.
(() => {
  if (globalThis.srccWriting) return globalThis.srccWriting();
  const host = document.createElement("div"), root = host.attachShadow({ mode: "closed" }), sheet = new CSSStyleSheet();
  host.style.cssText = "all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important";
  sheet.replaceSync(`${SrccDraw.CSS}canvas{position:fixed;inset:0;pointer-events:auto;cursor:crosshair}textarea{pointer-events:auto}.box{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);width:max-content;max-width:calc(100vw - 24px);box-sizing:border-box;pointer-events:auto;background:#11224e;border:1px solid #ffffff40;border-radius:14px;padding:6px 8px}.box p{margin:4px 6px;color:#fff;font:14px/1.4 Roboto,system-ui,sans-serif}.box p:empty{display:none}[hidden]{display:none!important}`);
  root.adoptedStyleSheets = [sheet];
  const canvas = document.createElement("canvas"), box = document.createElement("div"), note = document.createElement("p"); box.className = "box"; note.setAttribute("role", "status"); root.append(canvas, box); document.documentElement.append(host);
  // Drawn in page positions, so the marks move with the page when it scrolls.
  const draw = new SrccDraw({ canvas, view: () => ({ k: 1, x: -scrollX, y: -scrollY }) });
  const mouse = () => { canvas.style.pointerEvents = draw.tool ? "auto" : "none"; }; draw.onTool = mouse;
  const fit = () => draw.size(document.documentElement.clientWidth, innerHeight), roll = () => { draw.finishText(); draw.redraw(); };
  const keys = (e) => {
    if (draw.editor) return;
    const z = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z";
    if (e.key === "Escape") close(); else if (z) { e.shiftKey ? draw.redo() : draw.undo(); bar.sync(); } else return;
    e.preventDefault(); e.stopImmediatePropagation();
  };
  function close() { removeEventListener("resize", fit); removeEventListener("scroll", roll); removeEventListener("keydown", keys, true); host.remove(); globalThis.srccWriting = null; }
  const save = async () => {
    draw.finishText(); box.hidden = true; await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 60))); // the picture is taken without the tools
    const answer = await chrome.runtime.sendMessage({ type: "shot", title: document.title }).catch(() => null);
    box.hidden = false; note.textContent = answer?.ok ? "Saved to your Almira." : answer?.error || "This could not be saved. Reload the page and try again."; setTimeout(() => { note.textContent = ""; }, 5000);
  };
  const bar = draw.toolbar([["mouse", "Use the page (stop writing for a moment)", "M5 3l14 8-6 2-3 6z", () => { draw.finishText(); draw.tool = ""; mouse(); }, () => !draw.tool]]);
  const end = (label, text, on) => { const b = document.createElement("button"); b.type = "button"; b.title = label; b.textContent = text; b.addEventListener("click", on); bar.append(b); };
  bar.append(document.createElement("i")); end("Save a picture of this page to your Almira", "Save", save); end("Stop writing (Esc)", "Close", close); box.append(note, bar);
  addEventListener("resize", fit); addEventListener("scroll", roll, { passive: true }); addEventListener("keydown", keys, true); globalThis.srccWriting = close; fit();
})();
