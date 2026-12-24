/** Penny, the SRCC owl. Identical in all five apps: change all five.
 * Drawn in solid brand colours. It breathes and blinks slowly and stands still
 * for people who ask for less motion (rules in globals.css). */
export type MascotPose = "rest" | "wave" | "read" | "search" | "cheer" | "sleep" | "lost" | "hide" | "point";

// Wing angles in degrees from hanging straight down: [left, right].
const WINGS: Record<MascotPose, [number, number]> = {
    rest: [8, -8], wave: [8, -142], read: [-52, 52], search: [8, -100], cheer: [138, -138], sleep: [4, -4], lost: [8, 128], hide: [-138, 138], point: [8, -88],
};

const BODY = "fill-[#11224E] dark:fill-[#3B5CA6]";
const WING = "fill-[#2A4585] dark:fill-[#2B4682]";

function Eye({ x, pose }: { x: number; pose: MascotPose }) {
    if (pose === "sleep") return <path d={`M${x - 11} 66q11 9 22 0`} fill="none" strokeWidth="3.5" strokeLinecap="round" className="stroke-white" />;
    const [dx, dy] = pose === "read" ? [0, 5] : pose === "search" || pose === "point" ? [5, 0] : pose === "lost" ? [-3, -5] : [0, 0];
    return (
        <g className="mascot-eye" style={{ transformOrigin: `${x}px 64px` }}>
            <circle cx={x} cy="64" r="18" fill="#fff" />
            <circle cx={x + dx} cy={64 + dy} r="8.5" fill="#0B1733" />
            <circle cx={x + dx + 3} cy={61 + dy} r="2.8" fill="#fff" />
        </g>
    );
}

export function Mascot({ pose = "rest", size = 120, onNavy = false, title, className = "" }: { pose?: MascotPose; size?: number; /** Lighter body, for navy panels. */ onNavy?: boolean; title?: string; className?: string }) {
    const [left, right] = WINGS[pose];
    const body = onNavy ? "fill-[#4F70BD]" : BODY, wing = onNavy ? "fill-[#36549A]" : WING;
    return (
        <svg viewBox="0 0 160 172" width={size} height={size * 1.075} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true} className={`mascot shrink-0 overflow-visible ${className}`} data-pose={pose}>
            <ellipse cx="80" cy="164" rx="42" ry="5" className={onNavy ? "fill-[#0B1733]" : "fill-slate-200 dark:fill-slate-800"} />
            <path d="M62 152v7m-6 0h12M98 152v7m-6 0h12" stroke="#F87B1B" strokeWidth="5" strokeLinecap="round" />
            <g className="mascot-body">
                <g style={pose === "lost" ? { transform: "rotate(-5deg)", transformOrigin: "80px 150px" } : undefined}>
                    <path className={body} d="M80 32c13 0 22 3 28 6 6-2 11-6 14-11 4 9 4 19 1 27 5 9 7 21 7 34 0 40-19 66-50 66s-50-26-50-66c0-13 2-25 7-34-3-8-3-18 1-27 3 5 8 9 14 11 6-3 15-6 28-6z" />
                    <path fill="#fff" d="M80 92c19 0 31 12 31 29 0 16-12 26-31 26s-31-10-31-26c0-17 12-29 31-29z" />
                    <path d="M62 112h36M59 122h42M62 132h36" strokeWidth="2.5" strokeLinecap="round" className="stroke-slate-300" />
                    <Eye x={61} pose={pose} /><Eye x={99} pose={pose} />
                    <path fill="#F87B1B" d="M80 71l8 7c0 6-4 11-8 14-4-3-8-8-8-14z" />
                    {/* Graduation cap */}
                    <path className={wing} d="M55 27v11c8 6 42 6 50 0V27z" />
                    <path fill="#F87B1B" d="M80 8l44 15-44 15-44-15z" />
                    <path d="M118 24v17" stroke="#F87B1B" strokeWidth="3" strokeLinecap="round" /><circle cx="118" cy="44" r="4" fill="#F87B1B" />
                    {pose === "read" && (
                        <g><path fill="#F87B1B" d="M44 113l36 6 36-6v30l-36 6-36-6z" /><path fill="#fff" d="M49 111l31 6 31-6v27l-31 6-31-6z" /><path d="M80 117v27M56 120l17 3M56 127l17 3M104 120l-17 3M104 127l-17 3" className="stroke-slate-400" strokeWidth="2" strokeLinecap="round" /></g>
                    )}
                    <g className="mascot-wing" style={{ transform: `rotate(${left}deg)`, transformOrigin: "36px 92px" }}><path className={wing} d="M36 84c9 3 13 13 12 25-1 11-6 20-13 24-8-7-12-17-11-28 1-11 5-19 12-21z" /></g>
                    <g className={`mascot-wing ${pose === "wave" ? "mascot-hello" : ""}`} style={{ transform: `rotate(${right}deg)`, transformOrigin: "124px 92px" }}>
                        <path className={wing} d="M124 84c-9 3-13 13-12 25 1 11 6 20 13 24 8-7 12-17 11-28-1-11-5-19-12-21z" />
                    </g>
                    {pose === "search" && <g><path d="M150 100l-2 18" stroke="#F87B1B" strokeWidth="6" strokeLinecap="round" /><circle cx="152" cy="84" r="15" fill="#fff" stroke="#F87B1B" strokeWidth="5" /></g>}
                </g>
            </g>
            {pose === "cheer" && <g fill="#F87B1B"><circle cx="14" cy="34" r="7" /><circle cx="147" cy="30" r="7" /><circle cx="28" cy="10" r="4.5" /><circle cx="136" cy="6" r="4.5" /></g>}
            {pose === "sleep" && <path d="M126 30h12l-12 13h12M143 10h9l-9 10h9" fill="none" stroke="#F87B1B" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />}
            {pose === "lost" && <g><path d="M132 20c0-15 21-13 19 0-1 8-9 7-9 15" fill="none" stroke="#F87B1B" strokeWidth="5" strokeLinecap="round" /><circle cx="142" cy="45" r="3.4" fill="#F87B1B" /></g>}
        </svg>
    );
}
