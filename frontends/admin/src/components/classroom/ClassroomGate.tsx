"use client";

import type { ReactNode } from "react";

/**
 * Full-bleed navy stage used for every pre-join state of the observer view
 * (loading, consent, declined, error). Matches the ClassroomShell console:
 * slim status strip on top, content left-aligned in a flat panel - no
 * centered rounded card.
 */
export function ClassroomGate({
    status,
    title,
    tone = "default",
    children,
}: {
    status: string;
    title: string;
    tone?: "default" | "danger";
    children?: ReactNode;
}) {
    return (
        <div className="min-h-screen bg-[#0E1C42] text-white flex flex-col">
            <div className="h-12 shrink-0 border-b border-[#1D3163] bg-[#11224E] px-4 flex items-center gap-2">
                <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white ${
                        tone === "danger" ? "bg-red-600" : "bg-[#1D3163]"
                    }`}
                >
                    {status}
                </span>
                <span className="text-sm font-semibold truncate">Admin observer</span>
            </div>
            <div className="flex-1 flex items-center px-4 sm:px-10 lg:px-20 py-10">
                <section className="w-full max-w-xl">
                    <h1 className="text-2xl sm:text-3xl font-bold leading-tight break-words">{title}</h1>
                    {children}
                </section>
            </div>
        </div>
    );
}

export const gateBtnPrimary =
    "h-11 px-5 rounded-lg text-sm font-semibold bg-[#F87B1B] text-white hover:bg-[#E06A0F] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E1C42] disabled:opacity-60";
export const gateBtnSecondary =
    "h-11 px-5 rounded-lg text-sm font-semibold bg-[#1D3163] text-white hover:bg-[#25417F] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E1C42]";
export const gateBtnGhost =
    "h-11 px-3 rounded-lg text-sm font-semibold text-slate-300 hover:text-white transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B]";
