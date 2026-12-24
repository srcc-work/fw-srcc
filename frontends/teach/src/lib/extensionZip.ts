/** Makes the browser plugin's zip in the browser, with this portal's own addresses in it. */
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function crc32(data: Uint8Array) {
    let c = 0xffffffff;
    for (const b of data) c = TABLE[(c ^ b) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

/** A plain, uncompressed zip: the files are small and every computer can open it. */
export function zip(files: { name: string; data: Uint8Array }[]): Blob {
    const parts: Uint8Array[] = [], index: Uint8Array[] = [];
    let offset = 0;
    for (const f of files) {
        const name = new TextEncoder().encode(f.name), crc = crc32(f.data);
        const header = (central: boolean) => {
            const h = new DataView(new ArrayBuffer(central ? 46 : 30));
            h.setUint32(0, central ? 0x02014b50 : 0x04034b50, true);
            const at = central ? 6 : 4; // the central entry has one more version field
            if (central) h.setUint16(4, 20, true);
            h.setUint16(at, 20, true);
            h.setUint16(at + 2, 0x0800, true); // names are UTF-8
            h.setUint16(at + 8, 0x21, true); // 1 January 1980: zip dates cannot be empty
            h.setUint32(at + 10, crc, true);
            h.setUint32(at + 14, f.data.length, true);
            h.setUint32(at + 18, f.data.length, true);
            h.setUint16(at + 22, name.length, true);
            if (central) h.setUint32(42, offset, true);
            return new Uint8Array(h.buffer);
        };
        index.push(header(true), name);
        parts.push(header(false), name, f.data);
        offset += 30 + name.length + f.data.length;
    }
    const size = index.reduce((n, p) => n + p.length, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, size, true);
    end.setUint32(16, offset, true);
    return new Blob([...parts, ...index, new Uint8Array(end.buffer)] as BlobPart[], { type: "application/zip" });
}

/** The folder in the zip, and what the person looks for in the browser. */
export const pluginName = (role: "ADMIN" | "TEACHER") => (role === "ADMIN" ? "SRCC Admin" : "SRCC Teacher");
export const pluginFolder = (role: "ADMIN" | "TEACHER") => (role === "ADMIN" ? "srcc-admin-plugin" : "srcc-teacher-plugin");

/** `bundle` is packed for a teacher; for the office only the role and the name differ.
 * It is public/browser-extension.json, packed by scripts/bundle-extension.mjs. */
export function extensionZip(bundle: Record<string, string>, portal: string, api: string, role: "ADMIN" | "TEACHER"): Blob {
    const pattern = (origin: string) => { const u = new URL(origin); return `${u.protocol}//${u.hostname}/*`; }; // Chrome patterns have no port
    const fill = (s: string) => s.replaceAll("https://portal.invalid/*", pattern(portal)).replaceAll("https://api.invalid/*", pattern(api)).replaceAll("https://portal.invalid", new URL(portal).origin).replaceAll("https://api.invalid", new URL(api).origin)
        .replaceAll('ROLE = "TEACHER"', `ROLE = "${role}"`).replaceAll("SRCC Teacher", pluginName(role));
    return zip(Object.entries(bundle).map(([name, base64]) => {
        const raw = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        return { name: `${pluginFolder(role)}/${name}`, data: /^(manifest\.json|config\.js)$/.test(name) ? new TextEncoder().encode(fill(new TextDecoder().decode(raw))) : raw };
    }));
}
