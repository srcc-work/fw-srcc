"use client";

import { useState } from "react";
import { ChevronDown, Play, CheckCircle1 } from "@tailgrids/icons";

interface Episode {
    id: string;
    title: string;
    durationSeconds: number | null;
}

interface Module {
    id: string;
    title: string;
    episodes: Episode[];
}

function formatDuration(sec: number | null) {
    if (!sec) return "";
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
}

export function ModuleList({ modules, activeEpisodeId, onSelect }: { modules: Module[]; activeEpisodeId: string | null; onSelect: (moduleId: string, episodeId: string) => void }) {
    const [openModuleId, setOpenModuleId] = useState<string | null>(modules[0]?.id ?? null);

    return (
        <div className="flex flex-col gap-2.5">
            {modules.map((m) => {
                const isOpen = openModuleId === m.id;
                return (
                    <div key={m.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
                        <button
                            onClick={() => setOpenModuleId(isOpen ? null : m.id)}
                            className="w-full flex items-center justify-between px-4 py-3 text-left"
                        >
                            <div>
                                <p className="font-semibold text-sm text-slate-900 dark:text-white">{m.title}</p>
                                <p className="text-xs text-slate-500 mt-0.5">{m.episodes.length} episode{m.episodes.length === 1 ? "" : "s"}</p>
                            </div>
                            <ChevronDown size={16} className={`text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                        </button>
                        {isOpen && (
                            <div className="border-t border-slate-100 dark:border-slate-800">
                                {m.episodes.length === 0 ? (
                                    <p className="px-4 py-3 text-xs text-slate-400">No episodes yet.</p>
                                ) : (
                                    m.episodes.map((e) => {
                                        const active = e.id === activeEpisodeId;
                                        return (
                                            <button
                                                key={e.id}
                                                onClick={() => onSelect(m.id, e.id)}
                                                className={`w-full flex items-center gap-2.5 px-4 py-2.5 text-left text-sm border-b border-slate-50 dark:border-slate-800/60 last:border-b-0 transition-colors ${
                                                    active ? "bg-[#F0F9FF] dark:bg-[#F87B1B]/10 text-[#11224E] dark:text-[#F87B1B] font-semibold" : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5"
                                                }`}
                                            >
                                                {active ? <CheckCircle1 size={14} className="shrink-0" /> : <Play size={13} className="shrink-0 text-slate-400" />}
                                                <span className="flex-1 truncate">{e.title}</span>
                                                {e.durationSeconds != null && <span className="text-xs text-slate-400 shrink-0">{formatDuration(e.durationSeconds)}</span>}
                                            </button>
                                        );
                                    })
                                )}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
