"use client";

import { Play } from "@tailgrids/icons";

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

/** Numbered contents list: every module is a headed section, episodes are
 * numbered rows beneath it. The playing episode is marked with a solid navy
 * index chip. */
export function ModuleList({ modules, activeEpisodeId, onSelect }: { modules: Module[]; activeEpisodeId: string | null; onSelect: (moduleId: string, episodeId: string) => void }) {
    return (
        <div className="flex flex-col gap-6">
            {modules.map((m, mi) => (
                <section key={m.id}>
                    <h3 className="mb-2 flex items-baseline gap-2 text-sm font-semibold text-[#11224E] dark:text-white">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Module {mi + 1}</span>
                        {m.title}
                    </h3>
                    {m.episodes.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-slate-300 px-4 py-4 text-xs text-slate-400 dark:border-slate-700">No episodes yet.</p>
                    ) : (
                        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                            {m.episodes.map((e, ei) => {
                                const active = e.id === activeEpisodeId;
                                return (
                                    <li key={e.id}>
                                        <button
                                            type="button"
                                            onClick={() => onSelect(m.id, e.id)}
                                            aria-current={active ? "true" : undefined}
                                            className="grid w-full grid-cols-[1.75rem_1fr_auto] items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                        >
                                            <span
                                                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                                                    active ? "bg-[#11224E] text-white" : "text-slate-400"
                                                }`}
                                            >
                                                {active ? <Play size={12} /> : ei + 1}
                                            </span>
                                            <span className={`truncate text-sm ${active ? "font-semibold text-[#11224E] dark:text-white" : "text-slate-700 dark:text-slate-300"}`}>
                                                {e.title}
                                            </span>
                                            {e.durationSeconds != null && (
                                                <span className="text-xs tabular-nums text-slate-400">{formatDuration(e.durationSeconds)}</span>
                                            )}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>
            ))}
        </div>
    );
}
