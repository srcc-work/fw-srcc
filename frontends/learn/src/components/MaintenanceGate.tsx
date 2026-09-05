"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { getApiBaseUrl } from "@/lib/portal";
import Logo from "@public/logo.png";
import ThemeToggle from "@/components/ThemeToggle";

interface PlatformStatus {
    maintenanceMode: boolean;
    maintenanceMessage: string | null;
}

// Public, unauthenticated gate wired into the root layout, wrapping every
// page. Fails open on any error — a broken status check must never itself
// take the app down. Renders children immediately rather than blocking on
// the check, then swaps to the maintenance message if the check comes back
// positive (maintenance mode is a rare state; the common case shouldn't pay
// for a network round-trip before first paint). Admin is deliberately never
// gated by this component anywhere — see the platform-status feature notes —
// otherwise nobody could ever turn maintenance mode back off.
export default function MaintenanceGate({ children }: { children: React.ReactNode }) {
    const [status, setStatus] = useState<PlatformStatus | null>(null);

    useEffect(() => {
        fetch(`${getApiBaseUrl()}/platform/status`)
            .then((res) => res.json())
            .then((data) => {
                if (data.success) setStatus(data);
            })
            .catch(() => {
                // Fail open — status stays null, children render normally below.
            });
    }, []);

    if (status?.maintenanceMode) {
        return (
            <div className="min-h-screen bg-[#f3f7fb] dark:bg-slate-950">
                <header className="h-16 flex items-center justify-between px-4 lg:px-8 border-b border-slate-200/50 dark:border-slate-800/50 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl">
                    <div className="flex items-center gap-2">
                        <div
                            className="shadow-sm rounded-lg flex items-center justify-center shrink-0 bg-[#010824] dark:bg-transparent"
                            style={{ width: 34, height: 34 }}
                        >
                            <Image src={Logo} alt="Flextudy" width={27} height={27} />
                        </div>
                        <span className="font-extrabold text-[#0F172A] dark:text-[#E0F2FE] text-[20px]">
                            Flex<span className="text-[#0369A1]">tudy</span>
                        </span>
                    </div>
                    <ThemeToggle />
                </header>
                <div className="flex items-center justify-center px-4" style={{ minHeight: "calc(100vh - 4rem)" }}>
                    <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-sm text-center border border-slate-100 dark:border-slate-800 max-w-md w-full">
                        <h1 className="text-2xl font-bold mb-4 text-slate-900 dark:text-slate-100">
                            Down for maintenance
                        </h1>
                        <p className="text-slate-500 dark:text-slate-400">
                            {status.maintenanceMessage || "We're making some improvements and will be back shortly. Thanks for your patience."}
                        </p>
                    </div>
                </div>
            </div>
        );
    }

    return <>{children}</>;
}
