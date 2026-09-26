"use client";

import { useMemo, type ReactNode } from "react";
import { Play } from "@tailgrids/icons";

export interface ArchiveItem {
    id: string;
    title: string;
    /** Subject / batch line shown under the title. */
    subtitle?: string;
    /** ISO date of the session (drives grouping and the date tile). */
    date: string;
    startAt?: string | number | null;
    endAt?: string | number | null;
    durationMin?: number;
    /** Short trailing fact, e.g. "24 students" or teacher name. */
    meta?: string;
    isNew?: boolean;
    /** Extra row actions (e.g. admin delete), rendered after Watch. */
    actions?: ReactNode;
}

interface RecordingsArchiveProps {
    items: ArchiveItem[];
    onOpen: (item: ArchiveItem) => void;
}

const timeFmt: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit" };

function timeRange(item: ArchiveItem) {
    if (!item.startAt || !item.endAt) return null;
    return `${new Date(item.startAt).toLocaleTimeString(undefined, timeFmt)} - ${new Date(item.endAt).toLocaleTimeString(undefined, timeFmt)}`;
}

/**
 * Recordings archive: a latest-session spotlight followed by a dated ledger
 * grouped by month. Each row is a date tile, the session, and its actions - a
 * timeline read, not a grid of thumbnail cards.
 */
export default function RecordingsArchive({ items, onOpen }: RecordingsArchiveProps) {
    const { spotlight, months } = useMemo(() => {
        const sorted = [...items].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        const [first, ...rest] = sorted;
        const groups = new Map<string, ArchiveItem[]>();
        for (const item of rest) {
            const d = new Date(item.date);
            const key = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, "0")}`;
            groups.set(key, [...(groups.get(key) ?? []), item]);
        }
        return { spotlight: first ?? null, months: Array.from(groups.entries()) };
    }, [items]);

    if (!spotlight) return null;
    const spotlightRange = timeRange(spotlight);

    return (
        <div className="flex flex-col gap-8">
            <section className="dark flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl bg-room-surface p-5 sm:p-6 text-room-fg">
                <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#F87B1B]">Latest session</p>
                    <h2 className="mt-1 text-lg sm:text-xl font-bold leading-snug line-clamp-2">{spotlight.title}</h2>
                    <p className="mt-1 text-xs sm:text-sm text-room-muted">
                        {new Date(spotlight.date).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
                        {spotlightRange && ` · ${spotlightRange}`}
                        {spotlight.durationMin ? ` · ${spotlight.durationMin} min` : ""}
                        {spotlight.subtitle && ` · ${spotlight.subtitle}`}
                    </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    {spotlight.actions && <div className="rounded-lg bg-white">{spotlight.actions}</div>}
                    <button
                        type="button"
                        onClick={() => onOpen(spotlight)}
                        className="flex items-center justify-center gap-2 h-10 px-5 rounded-lg bg-[#F87B1B] hover:bg-[#E06A0F] text-white text-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-room-surface"
                    >
                        <Play size={16} />
                        Watch
                    </button>
                </div>
            </section>

            {months.map(([key, rows]) => {
                const label = new Date(rows[0].date).toLocaleDateString(undefined, { month: "long", year: "numeric" });
                return (
                    <section key={key} aria-label={label}>
                        <div className="flex items-baseline justify-between gap-3 border-b border-[var(--border)] pb-2 mb-1">
                            <h3 className="text-sm font-bold text-[var(--text-primary)]">{label}</h3>
                            <span className="text-xs text-[var(--text-muted)]">
                                {rows.length} session{rows.length === 1 ? "" : "s"}
                            </span>
                        </div>
                        <ul className="divide-y divide-[var(--border)]">
                            {rows.map((item) => {
                                const d = new Date(item.date);
                                const range = timeRange(item);
                                return (
                                    <li key={item.id} className="flex items-center gap-4 py-3">
                                        <div className="flex flex-col items-center justify-center w-14 h-14 shrink-0 rounded-lg bg-room-surface text-room-fg" aria-hidden>
                                            <span className="text-lg font-bold leading-none tabular-nums">{d.getDate()}</span>
                                            <span className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-room-muted">
                                                {d.toLocaleDateString(undefined, { weekday: "short" })}
                                            </span>
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <button
                                                type="button"
                                                onClick={() => onOpen(item)}
                                                className="max-w-full text-left text-sm font-bold text-[var(--text-primary)] hover:text-[#F87B1B] transition-colors truncate outline-none focus-visible:underline"
                                            >
                                                {item.title}
                                            </button>
                                            <p className="mt-0.5 text-xs text-[var(--text-muted)] truncate">
                                                {[item.subtitle, range, item.meta].filter(Boolean).join(" · ")}
                                            </p>
                                        </div>
                                        {item.isNew && (
                                            <span className="hidden sm:inline-block shrink-0 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">New</span>
                                        )}
                                        {item.durationMin ? (
                                            <span className="hidden sm:block shrink-0 w-16 text-right text-xs font-semibold tabular-nums text-[var(--text-muted)]">
                                                {item.durationMin} min
                                            </span>
                                        ) : null}
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => onOpen(item)}
                                                aria-label={`Watch ${item.title}`}
                                                className="flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-room-surface hover:bg-room-line text-room-fg text-xs font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B] focus-visible:ring-offset-2"
                                            >
                                                <Play size={14} />
                                                <span className="hidden sm:inline">Watch</span>
                                            </button>
                                            {item.actions}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                );
            })}
        </div>
    );
}
