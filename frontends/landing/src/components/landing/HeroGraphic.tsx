/** Hero right-column scene - a flat, static education illustration
 * (open book + graduation cap) rendered as inline SVG. Solid brand
 * colors only (navy/orange/white), no gradients/duotone - see the
 * "no gradients anywhere" / "no duotone anywhere" rules in CLAUDE.md.
 * Replaces the earlier owl-mascot illustration. */
export function HeroGraphic() {
    return (
        <svg
            viewBox="0 0 400 300"
            className="w-full h-full max-w-none"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
        >
            {/* Open book */}
            <path
                d="M60 210 L196 190 L196 235 L60 255 Z"
                fill="#FFFFFF"
            />
            <path
                d="M340 210 L204 190 L204 235 L340 255 Z"
                fill="#FFFFFF"
            />
            <path d="M196 190 L200 189 L204 190 L204 235 L200 236 L196 235 Z" fill="#F87B1B" />

            <path d="M78 220 L178 206" stroke="#11224E" strokeWidth="2.5" strokeLinecap="round" opacity="0.25" />
            <path d="M78 233 L178 219" stroke="#11224E" strokeWidth="2.5" strokeLinecap="round" opacity="0.25" />
            <path d="M78 246 L170 233" stroke="#11224E" strokeWidth="2.5" strokeLinecap="round" opacity="0.25" />

            <path d="M222 206 L322 220" stroke="#11224E" strokeWidth="2.5" strokeLinecap="round" opacity="0.25" />
            <path d="M222 219 L322 233" stroke="#11224E" strokeWidth="2.5" strokeLinecap="round" opacity="0.25" />
            <path d="M230 233 L322 246" stroke="#11224E" strokeWidth="2.5" strokeLinecap="round" opacity="0.25" />

            {/* Graduation cap, gently animated */}
            <g className="animate-srcc-float" style={{ transformOrigin: "200px 110px" } as React.CSSProperties}>
                <rect x="176" y="118" width="48" height="34" rx="4" fill="#FFFFFF" />
                <path d="M200 68 L296 106 L200 144 L104 106 Z" fill="#FFFFFF" />
                <path d="M200 68 L296 106 L200 116 L104 106 Z" fill="#F1F5F9" />
                <circle cx="200" cy="106" r="8" fill="#F87B1B" />
                <path
                    d="M262 112 L262 158 C262 158 254 168 246 158 L246 118"
                    stroke="#F87B1B"
                    strokeWidth="4"
                    strokeLinecap="round"
                />
            </g>
        </svg>
    );
}
