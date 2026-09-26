const PALETTE = ["#11224E", "#F87B1B", "#F87B1B", "#11224E", "#DC2626"];

function colorFor(seed: string) {
    let hash = 0;
    for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    return PALETTE[hash % PALETTE.length];
}

/** Initials avatar - no photo library for testimonials/faculty yet, so this
 * is the real, permanent look (not a lorem-ipsum placeholder circle). */
export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
    const initials = name
        .split(" ")
        .map((p) => p.charAt(0))
        .slice(0, 2)
        .join("")
        .toUpperCase();
    return (
        <div
            className="shrink-0 rounded-full flex items-center justify-center font-bold text-white"
            style={{ width: size, height: size, fontSize: size * 0.38, backgroundColor: colorFor(name) }}
        >
            {initials}
        </div>
    );
}
