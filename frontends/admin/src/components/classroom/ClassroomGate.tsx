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
        <div className="min-h-screen bg-room-bar text-room-fg flex flex-col">
            <div className="h-12 shrink-0 border-b border-room-line bg-room-surface px-4 flex items-center gap-2">
                <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white ${
                        tone === "danger" ? "bg-red-600" : "bg-room-line"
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
    "h-11 px-5 rounded-lg text-sm font-semibold bg-[#F87B1B] text-white hover:bg-[#E06A0F] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B] focus-visible:ring-offset-2 focus-visible:ring-offset-room-bar disabled:opacity-60";
export const gateBtnSecondary =
    "h-11 px-5 rounded-lg text-sm font-semibold bg-room-line text-room-fg hover:bg-room-line-hover transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B] focus-visible:ring-offset-2 focus-visible:ring-offset-room-bar";
export const gateBtnGhost =
    "h-11 px-3 rounded-lg text-sm font-semibold text-room-muted hover:text-room-fg transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B]";
