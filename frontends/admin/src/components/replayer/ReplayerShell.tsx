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
    /** Icon-only buttons in the stage's top-right corner (rotate / fullscreen). The panel toggle is added by the shell. */
    actions: ReactNode;
    /** The replay stage (whiteboard / screenshare / pinned video). */
    stage: ReactNode;
    /** Always-visible recorded-participant rail: left column on desktop, top row on phones. */
    strip: ReactNode;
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

const ICON_BTN =
    "relative flex h-9 w-9 items-center justify-center rounded-full border border-room-line bg-room-bar text-room-fg transition-colors hover:bg-room-line outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B]";

/**
 * Replayer composition, mirroring the live classroom: a slim header, an
 * always-visible participant rail (straight on the window background), the stage
 * with a timeline rail beneath it and, when toggled, a docked chat panel on the
 * right (bottom sheet on phones). Stage-corner icon buttons hold fullscreen /
 * rotate and the panel toggle. All panel bodies stay mounted (only hidden) so
 * scroll position survives the panel being closed.
 */
export default function ReplayerShell<T extends string>({
    identity,
    actions,
    stage,
    strip,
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
    const closeButton = (
        <button
            type="button"
            onClick={() => onPanelOpenChange(false)}
            title="Close panel"
            aria-label="Close panel"
            className="ml-auto flex h-8 w-8 items-center justify-center rounded-lg text-room-muted transition-colors hover:bg-room-line hover:text-room-fg outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B]"
        >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <path d="M18 6 6 18M6 6l12 12" />
            </svg>
        </button>
    );

    return (
        <div
            className={`flex flex-col overflow-hidden bg-room-bg text-room-fg ${
                pinned ? "fixed inset-0 z-50 h-[100dvh]" : "h-[100dvh] pt-14 max-lg:landscape:pt-0"
            }`}
        >
            {hidden}
            {!isFullscreen && (
                <header className="flex shrink-0 items-center gap-3 border-b border-room-line bg-room-bar px-4 py-1.5">
                    <div className="flex min-w-0 items-center gap-3">{identity}</div>
                </header>
            )}

            <main
                className={`flex min-h-0 flex-col gap-2 p-2 lg:flex-row lg:gap-3 lg:p-3 ${
                    isFullscreen ? "fixed inset-0 z-[100] bg-room-bg" : "flex-1"
                }`}
            >
                <div className="shrink-0 max-lg:max-h-[128px] lg:w-[152px]">{strip}</div>

                <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
                    <div className="relative min-h-0 flex-1">
                        <section className="dark relative flex h-full flex-col overflow-hidden rounded-2xl border border-room-line bg-room-surface">
                            {stage}
                        </section>
                        <div className="absolute right-3 top-3 z-30 flex items-center gap-2">
                            {actions}
                            <button
                                type="button"
                                onClick={() => onPanelOpenChange(!panelOpen)}
                                aria-pressed={panelOpen}
                                title={panelOpen ? "Hide chat" : "Show chat"}
                                aria-label={panelOpen ? "Hide chat" : "Show chat"}
                                className={`${ICON_BTN} ${panelOpen ? "!border-[#F87B1B] !bg-[#F87B1B] !text-white" : ""}`}
                            >
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                                </svg>
                            </button>
                        </div>
                    </div>
                    <footer className="shrink-0 px-1 pb-1">{transport}</footer>
                </div>

                <aside
                    aria-label="Chat"
                    className={`${panelOpen ? "flex" : "hidden"} z-40 flex-col overflow-hidden border border-room-line bg-room-surface max-lg:fixed max-lg:inset-x-2 max-lg:bottom-2 max-lg:h-[55dvh] max-lg:rounded-2xl lg:w-[340px] lg:shrink-0 lg:rounded-2xl`}
                >
                    {tabs.length > 1 ? (
                        <div role="tablist" className="flex shrink-0 items-center gap-1 border-b border-room-line px-2 pt-2">
                            {tabs.map((tab) => {
                                const isActive = tab.id === activeTab;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={isActive}
                                        onClick={() => onTabChange(tab.id)}
                                        className={`-mb-px flex items-center gap-1.5 whitespace-nowrap rounded-t-md border-b-2 px-3 py-2 text-xs font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B] ${
                                            isActive ? "border-[#F87B1B] text-[#F87B1B]" : "border-transparent text-room-muted hover:text-room-fg"
                                        }`}
                                    >
                                        {tab.icon}
                                        {tab.label}
                                    </button>
                                );
                            })}
                            {closeButton}
                        </div>
                    ) : (
                        <div className="flex shrink-0 items-center justify-between border-b border-room-line px-3 py-2">
                            <span className="text-sm font-semibold text-room-fg">{tabs[0]?.label ?? "Chat"}</span>
                            {closeButton}
                        </div>
                    )}
                    {panels.map((p) => (
                        <div key={p.id} className={`min-h-0 flex-1 overflow-y-auto bg-room-bg ${activeTab === p.id ? "block" : "hidden"}`}>
                            {p.node}
                        </div>
                    ))}
                </aside>
            </main>
        </div>
    );
}
