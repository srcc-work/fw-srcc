"use client";

import type { ReactNode } from "react";

export interface PanelTab<T extends string> {
    id: T;
    label: string;
    icon?: ReactNode;
    badge?: number;
    /** "alert" = unread/needs-attention (solid red), "neutral" = plain count. */
    badgeTone?: "neutral" | "alert";
}

interface ClassroomPanelTabsProps<T extends string> {
    tabs: PanelTab<T>[];
    active: T;
    onChange: (id: T) => void;
    /** Extra controls pinned to the right end of the strip (e.g. collapse). */
    trailing?: ReactNode;
}

export default function ClassroomPanelTabs<T extends string>({ tabs, active, onChange, trailing }: ClassroomPanelTabsProps<T>) {
    return (
        <div role="tablist" className="flex-shrink-0 flex items-center gap-1 border-b border-slate-200 dark:border-[#1D3163] px-2 pt-2">
            {tabs.map((tab) => {
                const isActive = tab.id === active;
                return (
                    <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => onChange(tab.id)}
                        className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B] rounded-t-md ${
                            isActive
                                ? "border-[#F87B1B] text-[#F87B1B]"
                                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-[#9AA8C7] dark:hover:text-white"
                        }`}
                    >
                        {tab.icon}
                        {tab.label}
                        {tab.badge !== undefined && tab.badge > 0 && (
                            <span
                                className={`min-w-[18px] text-center text-[10px] font-bold leading-none px-1.5 py-1 rounded-full text-white ${
                                    tab.badgeTone === "alert" ? "bg-red-600" : "bg-slate-500 dark:bg-[#1D3163]"
                                }`}
                            >
                                {tab.badge}
                            </span>
                        )}
                    </button>
                );
            })}
            {trailing && <div className="ml-auto flex items-center">{trailing}</div>}
        </div>
    );
}
