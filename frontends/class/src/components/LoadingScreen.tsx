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
// Layout: logo anchored top-left, a hairline progress rail across the top,
// and the status line bottom-left - nothing centered.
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
        <div className="relative flex h-screen w-full flex-col justify-between bg-white p-6 dark:bg-slate-950 md:p-10">
            <div className="absolute inset-x-0 top-0 h-0.5 overflow-hidden bg-slate-100 dark:bg-slate-800">
                <div className="h-full w-1/3 animate-[loadrail_1.4s_ease-in-out_infinite] bg-[#F87B1B]" />
            </div>
            <style>{`@keyframes loadrail{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}`}</style>
            <Image src={Logo} alt="SRCC" width={36} height={43} className="h-11 w-auto self-start" />
            <div className="max-w-sm">
                <p className="text-sm font-semibold text-[#11224E] dark:text-white">Loading your workspace</p>
                {stuck ? (
                    <div className="mt-1 flex items-center gap-3">
                        <p className="text-sm text-slate-500 dark:text-slate-400">This is taking longer than expected.</p>
                        <button
                            onClick={() => window.location.reload()}
                            className="text-sm font-semibold text-[#F87B1B] hover:underline"
                        >
                            Reload
                        </button>
                    </div>
                ) : (
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Getting things ready.</p>
                )}
            </div>
        </div>
    );
}
