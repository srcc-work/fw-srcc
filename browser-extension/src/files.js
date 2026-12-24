import { call } from "./api.js";

/** Puts a file into the signed-in person's Almira. */
export async function sendFile(file, name, parentId = null) {
  const to = await call("POST", "/almira/upload-url", { name, size: file.size, parentId });
  const res = await fetch(to.uploadUrl, { method: "PUT", headers: { "Content-Type": to.contentType }, body: file }).catch(() => null);
  if (!res?.ok) throw new Error("The file could not be sent. Please try again.");
  return call("POST", "/almira/files", { name, path: to.path, parentId });
}
export const fileName = (title, ending) => `${(title || "Note").replace(/[\\/]/g, "-").trim().slice(0, 120) || "Note"}.${ending}`;
export const keepText = (title, text) => sendFile(new Blob([text], { type: "text/plain" }), fileName(title, "txt"));

/** One PDF from JPEG pictures, one per page. Enough of the format for that and nothing more. */
export function pdf(pages, w, h) {
  const text = new TextEncoder(), parts = [], at = []; let size = 0;
  const put = (x) => { const b = typeof x === "string" ? text.encode(x) : x; parts.push(b); size += b.length; };
  const object = (n, ...body) => { at[n] = size; put(`${n} 0 obj\n`); body.forEach(put); put("\nendobj\n"); };
  put("%PDF-1.4\n"); object(1, "<</Type/Catalog/Pages 2 0 R>>"); object(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}]>>`);
  pages.forEach((p, i) => {
    const n = 3 + i * 3, draw = `q ${w} 0 0 ${h} 0 0 cm /I Do Q`;
    object(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`);
    object(n + 1, `<</Type/XObject/Subtype/Image/Width ${p.width}/Height ${p.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.data.length}>>stream\n`, p.data, "\nendstream");
    object(n + 2, `<</Length ${draw.length}>>stream\n${draw}\nendstream`);
  });
  const start = size, count = at.length; put(`xref\n0 ${count}\n0000000000 65535 f \n${at.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size ${count}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`);
  return new Blob(parts, { type: "application/pdf" });
}
