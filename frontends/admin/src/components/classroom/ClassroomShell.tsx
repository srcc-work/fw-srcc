"use client";

import type { ReactNode } from "react";
import ClassroomPanelTabs, { type PanelTab } from "./ClassroomPanelTabs";

export interface ClassroomShellPanel<T extends string> {
    id: T;
    node: ReactNode;
}

interface ClassroomShellProps<T extends string> {
    /** Slim strip above the stage: title, live/recording chips, timer. No controls. */
    identity: ReactNode;
    /** Bottom-centre floating dock (round icon buttons: mic / cam / share / effects / leave). */
    controls: ReactNode;
    /** Icon-only buttons in the stage's top-right corner (fullscreen, rotate...). The chat toggle is added by the shell. */
    actions?: ReactNode;
    /** Optional slim strip under the header (teacher stage tools). */
    toolbar?: ReactNode;
    /** The whiteboard / screenshare stage. */
    stage: ReactNode;
    /** Content rendered in the stage's footer line (e.g. rotate hint). */
    stageFooter?: ReactNode;
    /** Always-visible camera rail: left column on desktop, top row on phones. */
    strip: ReactNode;
    tabs: PanelTab<T>[];
    activeTab: T;
    onTabChange: (id: T) => void;
    panels: ClassroomShellPanel<T>[];
    panelOpen: boolean;
    onPanelOpenChange: (open: boolean) => void;
    /** Unread count shown on the chat toggle while the panel is closed. */
    unreadCount?: number;
    /** Pin the whole console over the app chrome (forced landscape). */
    pinned?: boolean;
}

const ICON_BTN =
    "relative flex h-9 w-9 items-center justify-center rounded-full border border-room-line bg-room-bar text-room-fg transition-colors hover:bg-room-line outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B]";

/**
 * Classroom composition: a slim identity strip on top; below it the camera rail
 * (always visible, straight on the window background), the stage, and - when
 * toggled - a docked chat panel on the right. Controls are a compact floating
 * pill at the stage's bottom centre. Phones: the rail becomes a horizontal row
 * on top and chat becomes a bottom sheet above the dock.
 *
 * All panel bodies stay mounted (only hidden) so chat sockets survive the panel
 * being closed.
 */
export default function ClassroomShell<T extends string>({
    identity,
    controls,
    actions,
    toolbar,
    stage,
    stageFooter,
    strip,
    tabs,
    activeTab,
    onTabChange,
    panels,
    panelOpen,
    onPanelOpenChange,
    unreadCount = 0,
    pinned = false,
}: ClassroomShellProps<T>) {
    const closeButton = (
        <button
            type="button"
            onClick={() => onPanelOpenChange(false)}
            title="Close chat"
            aria-label="Close chat"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-room-muted transition-colors hover:bg-room-line hover:text-room-fg outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B]"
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
            <header className="flex shrink-0 items-center gap-2 border-b border-room-line bg-room-bar px-4 py-1.5">{identity}</header>

            {toolbar && <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-room-line bg-room-bg px-4 py-2">{toolbar}</div>}

            <main className="flex min-h-0 flex-1 flex-col gap-2 p-2 lg:flex-row lg:gap-3 lg:p-3">
                <div className="shrink-0 max-lg:max-h-[128px] lg:w-[152px]">{strip}</div>

                <div className="relative min-h-0 min-w-0 flex-1">
                    <section className="dark relative flex h-full flex-col overflow-hidden rounded-2xl border border-room-line bg-room-surface">
                        {stage}
                        {stageFooter}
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
                            {!panelOpen && unreadCount > 0 && (
                                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                                    {unreadCount > 99 ? "99+" : unreadCount}
                                </span>
                            )}
                        </button>
                    </div>

                    <div className="pointer-events-none z-50 flex justify-center max-lg:fixed max-lg:inset-x-0 max-lg:bottom-3 lg:absolute lg:inset-x-0 lg:bottom-4">
                        <div className="pointer-events-auto flex max-w-[calc(100vw-1rem)] items-center gap-1.5 overflow-x-auto rounded-full border border-room-line bg-room-bar px-2 py-1.5">
                            {controls}
                        </div>
                    </div>
                </div>

                <aside
                    aria-label="Chat"
                    className={`${panelOpen ? "flex" : "hidden"} z-40 flex-col overflow-hidden border border-room-line bg-room-surface max-lg:fixed max-lg:inset-x-2 max-lg:bottom-[76px] max-lg:h-[52dvh] max-lg:rounded-2xl lg:w-[340px] lg:shrink-0 lg:rounded-2xl`}
                >
                    {tabs.length > 1 ? (
                        <ClassroomPanelTabs active={activeTab} onChange={onTabChange} tabs={tabs} trailing={closeButton} />
                    ) : (
                        <div className="flex shrink-0 items-center justify-between border-b border-room-line px-3 py-2">
                            <span className="text-sm font-semibold text-room-fg">{tabs[0]?.label ?? "Chat"}</span>
                            {closeButton}
                        </div>
                    )}
                    {panels.map((p) => (
                        <div key={p.id} className={`relative min-h-0 flex-1 overflow-hidden bg-room-bg ${activeTab === p.id ? "flex flex-col" : "hidden"}`}>
                            {p.node}
                        </div>
                    ))}
                </aside>
            </main>
        </div>
    );
}
