"use client";
import type { ClassItem } from "@/modules/teacher/TeacherContext";

interface ClassRailProps {
    classes: ClassItem[];
    selectedId: string | null;
    onSelect: (id: string) => void;
}

/** Recent classes as a selectable date-stamped list; replaces the header
 * class dropdown so switching sessions is one click. */
export function ClassRail({ classes, selectedId, onSelect }: ClassRailProps) {
    if (classes.length === 0) return null;
    return (
        <ul
            role="listbox"
            aria-label="Classes"
            className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 max-h-60 lg:max-h-[calc(100vh-10rem)] overflow-y-auto"
        >
            {classes.map((c) => {
                const d = new Date(c.scheduledFor);
                const active = c.id === selectedId;
                return (
                    <li key={c.id} role="option" aria-selected={active}>
                        <button
                            type="button"
                            onClick={() => onSelect(c.id)}
                            className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
                                active ? "bg-[#11224E] text-white" : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                            }`}
                        >
                            <span className={`w-11 shrink-0 text-center leading-none ${active ? "text-white" : "text-[#11224E] dark:text-white"}`}>
                                <span className="block text-[10px] font-semibold uppercase tracking-wider opacity-70">
                                    {d.toLocaleDateString("en-US", { month: "short" })}
                                </span>
                                <span className="mt-1 block text-xl font-bold tabular-nums">{d.getDate()}</span>
                            </span>
                            <span className="min-w-0">
                                <span className={`block text-sm font-semibold truncate ${active ? "text-white" : "text-slate-900 dark:text-white"}`}>{c.title}</span>
                                <span className={`block text-xs truncate ${active ? "text-white/70" : "text-slate-500"}`}>
                                    {c.subject ? `${c.subject} · ` : ""}
                                    {d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                                </span>
                            </span>
                        </button>
                    </li>
                );
            })}
        </ul>
    );
}
