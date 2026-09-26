"use client";
import Image from "next/image";
import { useEffect, useState } from "react";

const Logo = require("@public/logo.png");

// One consistent branded loading screen for every "waiting on the initial
// session/data fetch" moment across the app, instead of each provider having
// its own bare spinner. Uses Tailwind dark: classes (not JS colorScheme
// state) so it's correct even for the render that happens before hydration
// resolves the persisted color scheme.
//
// Self-detects "stuck too long" instead of spinning silently forever - every
// provider's initial-load fetch has a real but generous timeout (minutes,
// sized for legitimately slow operations elsewhere in the app), which from a
// user's perspective during app load is indistinguishable from a permanent
// hang if the backend is genuinely unreachable. Offers a reload instead of
// leaving the user staring at a spinner with no way out.
export function LoadingScreen() {
    const [stuck, setStuck] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => setStuck(true), 12000);
        return () => clearTimeout(timer);
    }, []);

    return (
        <div className="flex h-screen w-full items-center justify-center bg-slate-50 dark:bg-slate-950">
            <div className="flex flex-col items-center gap-5">
                <Image src={Logo} alt="SRCC" width={40} height={48} />
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 dark:border-slate-700 border-t-[#11224E] dark:border-t-slate-300" />
                {stuck && (
                    <div className="flex flex-col items-center gap-2 mt-1 text-center max-w-xs px-4">
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            This is taking longer than expected.
                        </p>
                        <button
                            onClick={() => window.location.reload()}
                            className="text-sm font-semibold text-[#F87B1B] hover:underline"
                        >
                            Reload
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
