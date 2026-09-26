"use client";

import type { ReactNode } from "react";
import ClassroomPanelTabs, { type PanelTab } from "./ClassroomPanelTabs";

export interface ClassroomShellPanel<T extends string> {
    id: T;
    node: ReactNode;
}

interface ClassroomShellProps<T extends string> {
    /** Left cluster of the command bar: title, live/recording chips, timer. */
    identity: ReactNode;
    /** Centre cluster: media controls (mic / cam / share / effects). */
    controls: ReactNode;
    /** Right cluster: fullscreen, leave, etc. Rendered after the panel toggle. */
    actions: ReactNode;
    /** Optional slim strip under the command bar (teacher stage tools). */
    toolbar?: ReactNode;
    /** The whiteboard / screenshare stage. */
    stage: ReactNode;
    /** Content rendered in the stage's footer line (e.g. rotate hint). */
    stageFooter?: ReactNode;
    tabs: PanelTab<T>[];
    activeTab: T;
    onTabChange: (id: T) => void;
    panels: ClassroomShellPanel<T>[];
    panelOpen: boolean;
    onPanelOpenChange: (open: boolean) => void;
    /** Total unread count shown on the panel toggle while the panel is closed. */
    unreadCount?: number;
    /** Pin the whole console over the app chrome (forced landscape). */
    pinned?: boolean;
}

/**
 * Classroom composition: one command bar on top (identity | media controls |
 * actions), a full-width stage below, and a floating conversation card
 * (People / Chat / Polls) over the stage's bottom-right corner - a bottom
 * sheet on phones. No docked sidebar and no bottom control dock.
 *
 * All panel bodies stay mounted (only hidden) so chat sockets and poll state
 * survive the card being closed.
 */
export default function ClassroomShell<T extends string>({
    identity,
    controls,
    actions,
    toolbar,
    stage,
    stageFooter,
    tabs,
    activeTab,
    onTabChange,
    panels,
    panelOpen,
    onPanelOpenChange,
    unreadCount = 0,
    pinned = false,
}: ClassroomShellProps<T>) {
    return (
        <div
            className={`flex flex-col overflow-hidden bg-[#0A1836] text-white ${
                pinned ? "fixed inset-0 z-50 h-[100dvh]" : "h-[100dvh] pt-14 max-lg:landscape:pt-0"
            }`}
        >
            <header className="grid grid-cols-[auto_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 px-4 py-2 shrink-0 bg-[#0E1C42] border-b border-[#1D3163]">
                <div className="col-span-2 lg:col-span-1 min-w-0 flex items-center gap-2">{identity}</div>
                <div className="row-start-2 col-start-1 lg:row-start-1 lg:col-start-2 flex items-center justify-start lg:justify-center gap-2 min-w-0">
                    {controls}
                </div>
                <div className="row-start-2 col-start-2 lg:row-start-1 lg:col-start-3 flex items-center justify-end gap-2">
                    <button
                        type="button"
                        onClick={() => onPanelOpenChange(!panelOpen)}
                        aria-pressed={panelOpen}
                        title={panelOpen ? "Hide people & chat" : "Show people & chat"}
                        className={`relative flex items-center gap-2 h-9 px-3 rounded-lg text-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E1C42] ${
                            panelOpen ? "bg-[#F87B1B] text-white hover:bg-[#E06A0F]" : "bg-[#1D3163] text-white hover:bg-[#25417F]"
                        }`}
                    >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                        </svg>
                        <span className="hidden sm:inline">Panel</span>
                        {!panelOpen && unreadCount > 0 && (
                            <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 flex items-center justify-center rounded-full bg-red-600 text-white text-[10px] font-bold">
                                {unreadCount > 99 ? "99+" : unreadCount}
                            </span>
                        )}
                    </button>
                    {actions}
                </div>
            </header>

            {toolbar && (
                <div className="flex items-center gap-2 px-4 py-2 shrink-0 flex-wrap bg-[#0A1836] border-b border-[#1D3163]">
                    {toolbar}
                </div>
            )}

            <main className="relative flex-1 min-h-0 p-2 lg:p-4">
                <section className="relative h-full flex flex-col overflow-hidden rounded-2xl border border-[#1D3163] bg-[#11224E]">
                    {stage}
                    {stageFooter}
                </section>

                <aside
                    aria-label="People, chat and polls"
                    className={`${panelOpen ? "flex" : "hidden"} flex-col overflow-hidden bg-[#11224E] border border-[#1D3163] z-40 fixed inset-x-0 bottom-0 h-[55dvh] rounded-t-2xl lg:absolute lg:inset-x-auto lg:right-6 lg:bottom-6 lg:w-[360px] lg:h-[min(560px,calc(100%-3rem))] lg:rounded-2xl`}
                >
                    <ClassroomPanelTabs
                        active={activeTab}
                        onChange={onTabChange}
                        tabs={tabs}
                        trailing={
                            <button
                                type="button"
                                onClick={() => onPanelOpenChange(false)}
                                title="Close panel"
                                aria-label="Close panel"
                                className="flex items-center justify-center h-8 w-8 rounded-lg text-[#9AA8C7] hover:bg-[#1D3163] hover:text-white transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B]"
                            >
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                                    <path d="M18 6 6 18M6 6l12 12" />
                                </svg>
                            </button>
                        }
                    />
                    {panels.map((p) => (
                        <div
                            key={p.id}
                            className={`flex-1 min-h-0 relative overflow-hidden bg-[#0A1836] ${activeTab === p.id ? "flex flex-col" : "hidden"}`}
                        >
                            {p.node}
                        </div>
                    ))}
                </aside>
            </main>
        </div>
    );
}
