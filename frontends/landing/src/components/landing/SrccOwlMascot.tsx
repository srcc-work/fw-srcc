/** SRCC brand mascot - generated via Stitch (2026-09-11), a flat-vector owl
 * in graduation cap holding an open ledger. Markup is inlined (not an
 * <img>) so each anatomical layer can idle-animate independently -
 * wings sway, cap tilts, eyes blink, corner sparkles twinkle - instead
 * of one static flattened image. */
export function SrccOwlMascot({ className = "" }: { className?: string }) {
    return (
        <svg viewBox="0 0 800 800" className={className} aria-hidden="true">
            <g
                className="srcc-mascot-part"
                style={{ animation: "srcc-owl-bob 4.2s ease-in-out infinite", transformOrigin: "400px 420px" }}
            >
                <g id="srcc-mascot-owl" transform="translate(0, 20)">
                    <g id="owl-feet">
                        <g fill="#F87B1B">
                            <ellipse cx="345" cy="625" rx="14" ry="9" />
                            <ellipse cx="365" cy="627" rx="14" ry="9" />
                            <ellipse cx="385" cy="625" rx="14" ry="9" />
                        </g>
                        <g fill="#F87B1B">
                            <ellipse cx="415" cy="625" rx="14" ry="9" />
                            <ellipse cx="435" cy="627" rx="14" ry="9" />
                            <ellipse cx="455" cy="625" rx="14" ry="9" />
                        </g>
                    </g>

                    <g id="owl-tail" fill="#0C1938">
                        <path d="M370,580 L400,645 L430,580 Z" />
                    </g>

                    <g id="owl-body">
                        <path
                            d="M400,210 C495,210 545,285 545,430 C545,545 485,620 400,620 C315,620 255,545 255,430 C255,285 305,210 400,210 Z"
                            fill="#11224E"
                        />
                        <path d="M305,260 L260,195 C275,235 285,265 315,285 Z" fill="#11224E" />
                        <path d="M495,260 L540,195 C525,235 515,265 485,285 Z" fill="#11224E" />
                        <path
                            d="M400,340 C465,340 495,395 495,490 C495,570 455,608 400,608 C345,608 305,570 305,490 C305,395 335,340 400,340 Z"
                            fill="#F4F6FB"
                        />
                        <g fill="none" stroke="#11224E" strokeWidth="4" strokeLinecap="round">
                            <path d="M375,410 Q388,422 400,410 Q412,422 425,410" />
                            <path d="M360,450 Q375,464 390,450 Q400,464 410,450 Q425,464 440,450" />
                            <path d="M375,490 Q388,504 400,490 Q412,504 425,490" />
                            <path d="M388,530 Q400,542 412,530" />
                        </g>
                    </g>

                    <g id="owl-face-static">
                        <path d="M320,264 Q352,254 384,272" fill="none" stroke="#F87B1B" strokeWidth="6" strokeLinecap="round" />
                        <path d="M480,264 Q448,254 416,272" fill="none" stroke="#F87B1B" strokeWidth="6" strokeLinecap="round" />
                        <path d="M400,305 L414,332 Q400,348 386,332 Z" fill="#F87B1B" />
                    </g>

                    <g
                        id="owl-eyes"
                        className="srcc-mascot-part"
                        style={{ animation: "srcc-owl-blink 4.8s ease-in-out infinite", transformOrigin: "400px 308px" }}
                    >
                        <circle cx="352" cy="308" r="54" fill="#11224E" />
                        <circle cx="448" cy="308" r="54" fill="#11224E" />
                        <circle cx="352" cy="308" r="46" fill="#FFFFFF" />
                        <circle cx="448" cy="308" r="46" fill="#FFFFFF" />
                        <circle cx="355" cy="308" r="24" fill="#11224E" />
                        <circle cx="445" cy="308" r="24" fill="#11224E" />
                        <circle cx="363" cy="298" r="8" fill="#FFFFFF" />
                        <circle cx="347" cy="316" r="3.5" fill="#FFFFFF" />
                        <circle cx="453" cy="298" r="8" fill="#FFFFFF" />
                        <circle cx="437" cy="316" r="3.5" fill="#FFFFFF" />
                    </g>

                    <g
                        id="owl-wing-left"
                        className="srcc-mascot-part"
                        style={{ animation: "srcc-owl-wing-left 3.2s ease-in-out infinite", transformOrigin: "268px 400px" }}
                    >
                        <path d="M268,360 C250,420 252,510 300,560 C306,530 308,480 306,440 C304,390 285,365 268,360 Z" fill="#0C1938" />
                    </g>

                    <g
                        id="owl-wing-book-right"
                        className="srcc-mascot-part"
                        style={{ animation: "srcc-owl-wing-right 3.6s ease-in-out infinite", transformOrigin: "495px 400px" }}
                    >
                        <g id="open-ledger" transform="translate(425, 415) rotate(-8)">
                            <path d="M10,95 L95,110 L180,95 L175,108 L95,124 L5,108 Z" fill="#0C1938" />
                            <polygon points="12,18 95,28 95,108 12,94" fill="#FFFFFF" stroke="#11224E" strokeWidth="3" strokeLinejoin="round" />
                            <polygon points="95,28 178,18 178,94 95,108" fill="#FFFFFF" stroke="#11224E" strokeWidth="3" strokeLinejoin="round" />
                            <line x1="95" y1="28" x2="95" y2="108" stroke="#F87B1B" strokeWidth="3" />
                            <g stroke="#11224E" strokeWidth="2" opacity="0.85" strokeLinecap="round">
                                <line x1="22" y1="36" x2="85" y2="43" />
                                <line x1="22" y1="50" x2="85" y2="57" />
                                <line x1="22" y1="64" x2="85" y2="71" />
                                <line x1="22" y1="78" x2="85" y2="85" />
                                <line x1="62" y1="32" x2="62" y2="98" stroke="#F87B1B" strokeWidth="1.5" />
                            </g>
                            <g stroke="#11224E" strokeWidth="2" opacity="0.85" strokeLinecap="round">
                                <line x1="105" y1="43" x2="168" y2="36" />
                                <line x1="105" y1="57" x2="168" y2="50" />
                                <line x1="105" y1="71" x2="168" y2="64" />
                                <line x1="105" y1="85" x2="168" y2="78" />
                                <line x1="138" y1="32" x2="138" y2="98" stroke="#F87B1B" strokeWidth="1.5" />
                            </g>
                            <path d="M95,28 Q102,65 110,118 L104,115 L98,122 Q94,70 95,28 Z" fill="#F87B1B" />
                        </g>
                        <path d="M495,350 C545,395 565,465 525,550 C510,545 490,515 480,480 C470,445 480,390 495,350 Z" fill="#0C1938" />
                        <path d="M472,460 C485,490 498,530 455,548 C448,518 458,485 472,460 Z" fill="#11224E" />
                    </g>

                    <g
                        id="owl-mortarboard"
                        className="srcc-mascot-part"
                        style={{ animation: "srcc-owl-cap-tilt 5s ease-in-out infinite", transformOrigin: "400px 210px" }}
                    >
                        <path d="M352,206 C352,192 448,192 448,206 L438,226 C438,236 362,236 362,226 Z" fill="#0C1938" />
                        <ellipse cx="400" cy="226" rx="38" ry="8" fill="#F87B1B" opacity="0.9" />
                        <polygon points="400,132 525,178 400,224 275,178" fill="#11224E" />
                        <polygon points="400,224 525,178 525,185 400,231 275,185 275,178" fill="#0C1938" />
                        <ellipse cx="400" cy="178" rx="8" ry="5" fill="#F87B1B" />
                        <path d="M400,178 Q335,186 312,230" fill="none" stroke="#F87B1B" strokeWidth="5" strokeLinecap="round" />
                        <circle cx="312" cy="232" r="4.5" fill="#0C1938" />
                        <path d="M308,234 L316,234 L322,274 L302,274 Z" fill="#F87B1B" />
                        <line x1="307" y1="274" x2="307" y2="260" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.4" />
                        <line x1="312" y1="274" x2="312" y2="256" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.4" />
                        <line x1="317" y1="274" x2="317" y2="260" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.4" />
                    </g>

                    <g
                        id="sparkle-intellect"
                        className="srcc-mascot-part"
                        fill="#F87B1B"
                        style={{ animation: "srcc-owl-twinkle 2.4s ease-in-out infinite" }}
                    >
                        <path d="M260,260 Q270,260 270,250 Q270,260 280,260 Q270,260 270,270 Q270,260 260,260 Z" />
                        <path
                            d="M535,268 Q543,268 543,260 Q543,268 551,268 Q543,268 543,276 Q543,268 535,268 Z"
                            transform="scale(0.8) translate(140, 20)"
                            style={{ animationDelay: "0.6s" }}
                        />
                    </g>
                </g>
            </g>
        </svg>
    );
}
