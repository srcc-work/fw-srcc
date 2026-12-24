/** Embed and thumbnail URLs for a YouTube or Vimeo link, or null if it is neither. */
export function videoEmbed(raw: string): { embed: string; thumb: string | null } | null {
    let u: URL;
    try { u = new URL(raw); } catch { return null; }
    const host = u.hostname.replace(/^(www|m)\./, "");
    const parts = u.pathname.split("/").filter(Boolean);
    if (host === "youtu.be" || host === "youtube.com") {
        const id = host === "youtu.be" ? parts[0] : u.searchParams.get("v") ?? (["embed", "shorts", "live"].includes(parts[0]) ? parts[1] : undefined);
        const list = u.searchParams.get("list");
        if (id && /^[\w-]{11}$/.test(id)) return { embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`, thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` };
        return list && /^[\w-]+$/.test(list) ? { embed: `https://www.youtube-nocookie.com/embed/videoseries?list=${list}`, thumb: null } : null;
    }
    if (host === "vimeo.com" || host === "player.vimeo.com") {
        const id = parts.find((p) => /^\d+$/.test(p));
        return id ? { embed: `https://player.vimeo.com/video/${id}?autoplay=1`, thumb: null } : null;
    }
    return null;
}
