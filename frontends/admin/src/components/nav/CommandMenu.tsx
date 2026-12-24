"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search1 } from "@tailgrids/icons";
import { NAV, PROFILE_ITEM, groupItems } from "./navConfig";
import { ACTIONS, FLOWS } from "@/lib/workflows";

const DO = [
    ...ACTIONS.map((x) => ({ href: x.href, label: x.label, icon: x.icon, description: undefined as string | undefined, words: x.words ?? "", group: "Do it now", key: `a-${x.label}` })),
    ...FLOWS.map((f) => ({ href: `/workflows/${f.key}`, label: f.title, icon: f.icon, description: f.purpose as string | undefined, words: "", group: "Step by step", key: `f-${f.key}` })),
];
const PAGES = [...NAV.flatMap((g) => groupItems(g).map((item) => ({ ...item, group: g.label }))), { ...PROFILE_ITEM, group: "Account" }]
    .filter((p, i, all) => all.findIndex((q) => q.href === p.href) === i)
    .map((p) => ({ href: p.href, label: p.label, icon: p.icon, description: p.description, words: "", group: p.group, key: p.href }));
const ALL = [...DO, ...PAGES];

/** Jump to any page, or start any job, by typing. Opens with Ctrl/Cmd + K or the search button in the header. */
export function CommandMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
    const router = useRouter();
    const [query, setQuery] = useState("");
    const [index, setIndex] = useState(0);
    const list = useRef<HTMLUListElement>(null);

    const results = useMemo(() => {
        const words = query.toLowerCase().split(/\s+/).filter(Boolean);
        return ALL.filter((p) => words.every((w) => `${p.label} ${p.description ?? ""} ${p.group} ${p.words}`.toLowerCase().includes(w)));
    }, [query]);

    useEffect(() => { list.current?.children[index]?.scrollIntoView({ block: "nearest" }); }, [index]);

    if (!open) return null;
    const close = () => { setQuery(""); setIndex(0); onClose(); };
    const go = (href?: string) => { if (href) { close(); router.push(href); } };

    return (
        <div className="fixed inset-0 z-[60] flex items-start justify-center bg-[#0A1836]/60 p-4 pt-[12vh]" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
            <div role="dialog" aria-modal="true" aria-label="Go to a page" className="pop-in w-full max-w-[560px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
                <div className="flex items-center gap-3 border-b border-slate-200 px-4 dark:border-slate-700">
                    <Search1 size={18} className="shrink-0 text-slate-400" />
                    <input
                        autoFocus
                        type="search"
                        value={query}
                        onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
                        onKeyDown={(e) => {
                            if (e.key === "Escape") close();
                            else if (e.key === "Enter") go(results[index]?.href);
                            else if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => Math.min(results.length - 1, i + 1)); }
                            else if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => Math.max(0, i - 1)); }
                        }}
                        placeholder="Search pages and actions"
                        aria-label="Search pages and actions"
                        className="h-14 w-full bg-transparent text-base text-[#11224E] outline-none placeholder:text-slate-400 dark:text-white"
                    />
                </div>
                <ul ref={list} className="thin-scrollbar max-h-[50vh] overflow-y-auto p-2">
                    {results.map((p, i) => {
                        const Icon = p.icon;
                        const on = i === index;
                        return (
                            <li key={p.key}>
                                <button
                                    type="button"
                                    onMouseMove={() => setIndex(i)}
                                    onClick={() => go(p.href)}
                                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${on ? "bg-[#11224E] text-white dark:bg-[#F87B1B]" : "text-slate-700 dark:text-slate-200"}`}
                                >
                                    <Icon size={18} className="shrink-0" />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-semibold">{p.label}</span>
                                        {p.description && <span className={`block truncate text-xs ${on ? "text-white/80" : "text-slate-500 dark:text-slate-400"}`}>{p.description}</span>}
                                    </span>
                                    <span className={`hidden shrink-0 text-xs sm:block ${on ? "text-white/80" : "text-slate-400"}`}>{p.group}</span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
                {results.length === 0 && <p className="px-4 pb-8 pt-4 text-center text-sm text-slate-500">Nothing matches “{query}”.</p>}
            </div>
        </div>
    );
}
