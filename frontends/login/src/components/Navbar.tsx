"use client";

import Link from "next/link";
import Image from "next/image";
import Logo from "@public/logo.png";
import ThemeToggle from "./ThemeToggle";

// Themed to match frontends/landing's LandingNavbar.tsx - same sticky h-20
// bar, same 40x40 bare logo + two-line stacked text block. No mega-menu here
// (single-purpose auth page), just a link back to the marketing site.
export default function Navbar() {
    const landingUrl = process.env.NEXT_PUBLIC_LANDING_URL || "http://localhost:3110";

    return (
        <header className="sticky top-0 z-40 h-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 shadow-[0_1px_2px_rgba(17,34,78,0.04)] px-4 lg:px-8 flex items-center justify-between shrink-0">
            <a
                href={landingUrl}
                className="flex items-center gap-2.5 text-xl tracking-tight font-bold"
            >
                {/* Never wrap the logo in a colored box/tile - locked 2026-09-11,
                    render it bare against whatever's behind it. */}
                <Image src={Logo} alt="SRCC" width={34} height={40} priority className="shrink-0" />
                <div className="flex flex-col leading-tight">
                    <span className="font-extrabold text-[#11224E] dark:text-[#F4F6FB] text-[20px]">SRCC</span>
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 -mt-0.5">
                        Login
                    </span>
                </div>
            </a>

            <div className="flex items-center gap-4">
                <a
                    href={landingUrl}
                    className="hidden sm:inline text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-[#11224E] dark:hover:text-white transition-colors"
                >
                    &larr; Back to site
                </a>
                <ThemeToggle />
            </div>
        </header>
    );
}
