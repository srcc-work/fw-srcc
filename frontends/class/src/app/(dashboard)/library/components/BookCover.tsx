const TONES = ["#11224E", "#F87B1B", "#1F2937", "#0F172A"] as const;

function toneFor(seed: string) {
    let sum = 0;
    for (let i = 0; i < seed.length; i++) sum += seed.charCodeAt(i);
    return TONES[sum % TONES.length];
}

/** Deterministic per-title accent used for the top band and spine highlight -
 * offset from the base tone so it never lands on the exact same hex (would
 * disappear against the cover), but stays in the same solid-color family
 * (no light-tint pairing, which the no-duotone rule forbids). */
function accentFor(seed: string) {
    const idx = TONES.findIndex((t) => t === toneFor(seed));
    return TONES[(idx + 1) % TONES.length];
}

export function BookCover({ title, author, category }: { title: string; author?: string | null; category: string | null }) {
    const bg = toneFor(title || "book");
    const accent = accentFor(title || "book");

    return (
        <div
            className="relative w-full aspect-[2/3] rounded-md shrink-0 shadow-md overflow-hidden"
            style={{ backgroundColor: bg }}
        >
            {/* Spine */}
            <div className="absolute inset-y-0 left-0 w-[8%] rounded-l-md" style={{ backgroundColor: "rgba(0,0,0,0.28)" }} />
            <div className="absolute inset-y-0 left-[8%] w-px bg-white/10" />

            {/* Page-stack edge */}
            <div className="absolute inset-y-1 right-0 w-[3%] bg-white/10 rounded-r-sm" />
            <div className="absolute inset-y-2 right-[3%] w-px bg-white/5" />

            {/* Accent band */}
            <div className="absolute top-0 inset-x-[8%] h-1.5" style={{ backgroundColor: accent }} />

            <div className="absolute inset-0 pl-[10%] pr-[6%] py-6 flex flex-col items-center justify-center text-center gap-2">
                <p className="font-bold text-[13px] leading-tight text-white line-clamp-4 [text-wrap:balance]">
                    {title}
                </p>
                {author && (
                    <p className="text-[10px] font-medium text-white/60 truncate w-full">{author}</p>
                )}
            </div>

            {category && (
                <div className="absolute bottom-0 inset-x-[8%] pb-1.5 pt-1 border-t border-white/15">
                    <span className="block text-center text-[8px] font-bold uppercase tracking-widest text-white/55 truncate">
                        {category}
                    </span>
                </div>
            )}
        </div>
    );
}
