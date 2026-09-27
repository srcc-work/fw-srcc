"use client";

import type { ReactNode } from "react";

export interface ReplayerTab<T extends string> {
    id: T;
    label: string;
    icon?: ReactNode;
}

interface ReplayerShellProps<T extends string> {
    /** Left of the header: back link, title, recorded time range. */
    identity: ReactNode;
    /** Right of the header: rotate / fullscreen buttons. */
    actions: ReactNode;
    /** The replay stage (whiteboard / screenshare / pinned video). */
    stage: ReactNode;
    /** Timeline rail rendered under the stage. */
    transport: ReactNode;
    tabs: ReplayerTab<T>[];
    activeTab: T;
    onTabChange: (id: T) => void;
    panels: { id: T; node: ReactNode }[];
    panelOpen: boolean;
    onPanelOpenChange: (open: boolean) => void;
    /** Stage + rail cover the viewport (header hidden). */
    isFullscreen?: boolean;
    /** Pin over the app chrome (forced landscape on phones). */
    pinned?: boolean;
    /** Hidden helpers (duration pre-loaders) mounted next to the stage. */
    hidden?: ReactNode;
}

/**
 * Replayer composition: a slim header, a full-bleed stage, a timeline rail
 * (full-width scrubber over a control row) and a floating conversation card
 * (People / Chat / Polls) that sits over the stage's bottom-right corner - a
 * bottom sheet on phones. There is no docked sidebar and no header inside the
 * stage. All panel bodies stay mounted (only hidden) so scroll position and
 * live media survive the card being closed.
 */
export default function ReplayerShell<T extends string>({
    identity,
    actions,
    stage,
    transport,
    tabs,
    activeTab,
    onTabChange,
    panels,
    panelOpen,
    onPanelOpenChange,
    isFullscreen = false,
    pinned = false,
    hidden,
}: ReplayerShellProps<T>) {
    return (
        <div
            className={`flex flex-col overflow-hidden bg-[#0A1836] text-white ${
                pinned ? "fixed inset-0 z-50 h-[100dvh]" : "h-[100dvh] pt-14 max-lg:landscape:pt-0"
            }`}
        >
            {hidden}
            {!isFullscreen && (
                <header className="flex items-center justify-between gap-3 px-4 py-2 shrink-0 bg-[#0E1C42] border-b border-[#1D3163]">
                    <div className="min-w-0 flex items-center gap-3">{identity}</div>
                    <div className="flex items-center gap-2 shrink-0">{actions}</div>
                </header>
            )}

            <main
                className={`flex flex-col min-h-0 ${
                    isFullscreen ? "fixed inset-0 z-[100] bg-[#0A1836]" : "flex-1"
                }`}
            >
                <section className="relative flex-1 min-h-0 m-2 lg:m-4 mb-0 lg:mb-0 flex flex-col overflow-hidden rounded-2xl border border-[#1D3163] bg-[#11224E]">
                    {stage}

                    <aside
                        aria-label="People, chat and polls"
                        className={`${panelOpen ? "flex" : "hidden"} flex-col overflow-hidden bg-[#11224E] border border-[#1D3163] z-40 fixed inset-x-0 bottom-0 h-[55dvh] rounded-t-2xl lg:absolute lg:inset-x-auto lg:right-4 lg:bottom-4 lg:w-[360px] lg:h-auto lg:max-h-[min(560px,calc(100%-2rem))] lg:min-h-[200px] lg:rounded-2xl`}
                    >
                        <div role="tablist" className="shrink-0 flex items-center gap-1 border-b border-[#1D3163] px-2 pt-2">
                            {tabs.map((tab) => {
                                const isActive = tab.id === activeTab;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={isActive}
                                        onClick={() => onTabChange(tab.id)}
                                        className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold whitespace-nowrap border-b-2 -mb-px rounded-t-md transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B] ${
                                            isActive ? "border-[#F87B1B] text-[#F87B1B]" : "border-transparent text-[#9AA8C7] hover:text-white"
                                        }`}
                                    >
                                        {tab.icon}
                                        {tab.label}
                                    </button>
                                );
                            })}
                            <button
                                type="button"
                                onClick={() => onPanelOpenChange(false)}
                                title="Close panel"
                                aria-label="Close panel"
                                className="ml-auto flex items-center justify-center h-8 w-8 rounded-lg text-[#9AA8C7] hover:bg-[#1D3163] hover:text-white transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B]"
                            >
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                                    <path d="M18 6 6 18M6 6l12 12" />
                                </svg>
                            </button>
                        </div>
                        {panels.map((p) => (
                            <div
                                key={p.id}
                                className={`flex-1 min-h-0 overflow-y-auto bg-[#0A1836] ${activeTab === p.id ? "block" : "hidden"}`}
                            >
                                {p.node}
                            </div>
                        ))}
                    </aside>
                </section>

                <footer className="shrink-0 px-2 lg:px-4 py-3">{transport}</footer>
            </main>
        </div>
    );
}
