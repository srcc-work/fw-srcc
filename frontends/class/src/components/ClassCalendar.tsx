"use client";
// Identical in teach, class and admin: change all three.
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "@tailgrids/icons";
import { SegmentedControl } from "@/components/ui/FormFields";

export type CalendarTone = "upcoming" | "live" | "done" | "missed";
export interface CalendarEvent { id: string; title: string; detail?: string; start: Date; minutes: number; tone: CalendarTone }
/** A holiday or event that covers whole days. Dates are YYYY-MM-DD. */
export interface CalendarDay { id: string; title: string; kind: string; startDate: string; endDate: string }
type View = "day" | "week" | "month";

const HOUR = 56; // px
const TONE: Record<CalendarTone, { label: string; block: string; dot: string }> = {
    upcoming: { label: "Upcoming", block: "bg-[#11224E] text-white dark:bg-[#33508F]", dot: "bg-[#11224E] dark:bg-[#7D97D1]" },
    live: { label: "Now", block: "bg-[#F87B1B] text-white", dot: "bg-[#F87B1B]" },
    done: { label: "Done", block: "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100", dot: "bg-slate-400" },
    missed: { label: "Missed", block: "border border-dashed border-slate-400 bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-300", dot: "border border-slate-400" },
};

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const monday = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const show = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-IN", o);
const clock = (d: Date) => d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const startMinute = (e: CalendarEvent) => e.start.getHours() * 60 + e.start.getMinutes();
const endMinute = (e: CalendarEvent) => Math.min(24 * 60, startMinute(e) + Math.max(e.minutes, 25)); // short classes stay tall enough to read
const spoken = (e: CalendarEvent) => `${e.title}, ${show(e.start, { weekday: "long", day: "numeric", month: "long" })}, ${clock(e.start)}, ${TONE[e.tone].label}`;

type Block = { top: number; height: number; lane: number; lanes: number; event?: CalendarEvent; hidden?: number };

/** Places events that overlap side by side. Past `cap` lanes the rest become one "+n" block. */
function layoutDay(events: CalendarEvent[], cap: number): Block[] {
    const out: Block[] = [];
    let group: { e: CalendarEvent; lane: number }[] = [], laneEnds: number[] = [];
    const flush = () => {
        const lanes = Math.min(laneEnds.length, cap), over = laneEnds.length > cap;
        const place = (from: number, to: number, lane: number) => ({ top: from, height: to - from, lane, lanes });
        const hidden = over ? group.filter((g) => g.lane >= cap - 1).map((g) => g.e) : [];
        for (const g of group) if (!over || g.lane < cap - 1) out.push({ ...place(startMinute(g.e), endMinute(g.e), g.lane), event: g.e });
        if (hidden.length) out.push({ ...place(Math.min(...hidden.map(startMinute)), Math.max(...hidden.map(endMinute)), cap - 1), hidden: hidden.length });
        group = []; laneEnds = [];
    };
    for (const e of events) {
        if (group.length && laneEnds.every((end) => end <= startMinute(e))) flush();
        let lane = laneEnds.findIndex((end) => end <= startMinute(e));
        if (lane < 0) lane = laneEnds.length;
        laneEnds[lane] = endMinute(e);
        group.push({ e, lane });
    }
    flush();
    return out;
}

const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysOn = (dates: CalendarDay[], d: Date) => { const iso = isoOf(d); return dates.filter((x) => x.startDate <= iso && x.endDate >= iso); };
const DayTag = ({ day, className = "" }: { day: CalendarDay; className?: string }) => <span title={day.title} className={`block w-full truncate rounded px-1.5 py-0.5 text-left text-[11px] font-semibold text-white ${day.kind === "HOLIDAY" ? "bg-emerald-700" : "bg-violet-700"} ${className}`}>{day.title}</span>;

interface GridProps { dates: CalendarDay[]; byDay: Map<string, CalendarEvent[]>; now: Date; onSelect: (id: string) => void; onOpenDay: (d: Date) => void }

function TimeGrid({ days, dates, byDay, now, onSelect, onOpenDay }: GridProps & { days: Date[] }) {
    const shown = days.flatMap((d) => byDay.get(dayKey(d)) ?? []);
    const from = Math.min(8, ...shown.map((e) => e.start.getHours())), to = Math.max(19, ...shown.map((e) => Math.ceil(endMinute(e) / 60)));
    const y = (minute: number) => ((minute - from * 60) / 60) * HOUR;
    const single = days.length === 1, nowMinute = now.getHours() * 60 + now.getMinutes();
    return (
        <div className="thin-scrollbar overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface-card)]">
            <div className="grid" style={{ gridTemplateColumns: `3.75rem repeat(${days.length}, minmax(${single ? 0 : 120}px, 1fr))` }}>
                <div className="sticky left-0 z-20 border-b border-[var(--border)] bg-[var(--surface-card)]" />
                {days.map((d) => {
                    const today = dayKey(d) === dayKey(now);
                    return (
                        <button key={dayKey(d)} type="button" disabled={single} onClick={() => onOpenDay(d)} aria-label={`Open ${show(d, { weekday: "long", day: "numeric", month: "long" })}`}
                            className="flex min-w-0 flex-col items-center gap-1 border-b border-l border-[var(--border)] px-1 py-2.5 text-xs font-semibold text-[var(--text-muted)] enabled:hover:bg-slate-50 dark:enabled:hover:bg-slate-800">
                            <span className="flex items-center gap-2">{show(d, { weekday: "short" })}
                            <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${today ? "bg-[#11224E] text-white dark:bg-[#33508F]" : "text-[#11224E] dark:text-white"}`}>{d.getDate()}</span></span>
                            {daysOn(dates, d).map((x) => <DayTag key={x.id} day={x} className="text-center" />)}
                        </button>
                    );
                })}
                <div className="sticky left-0 z-20 bg-[var(--surface-card)]" style={{ height: (to - from) * HOUR }}>
                    {Array.from({ length: to - from }, (_, i) => i > 0 && (
                        <span key={i} className="absolute right-2 -translate-y-1/2 whitespace-nowrap text-[11px] tabular-nums text-[var(--text-muted)]" style={{ top: i * HOUR }}>
                            {new Date(2000, 0, 1, from + i).toLocaleTimeString("en-IN", { hour: "numeric" })}
                        </span>
                    ))}
                </div>
                {days.map((d) => (
                    <div key={dayKey(d)} className="relative border-l border-[var(--border)]" style={{ height: (to - from) * HOUR }}>
                        {Array.from({ length: to - from }, (_, i) => i > 0 && <div key={i} aria-hidden className="absolute inset-x-0 border-t border-slate-100 dark:border-slate-800" style={{ top: i * HOUR }} />)}
                        {layoutDay(byDay.get(dayKey(d)) ?? [], single ? 6 : 3).map((b) => {
                            const style = { top: y(b.top) + 1, height: (b.height / 60) * HOUR - 2, left: `calc(${(b.lane / b.lanes) * 100}% + 2px)`, width: `calc(${100 / b.lanes}% - 4px)` };
                            if (!b.event) return <button key={`more-${b.top}`} type="button" onClick={() => onOpenDay(d)} disabled={single} style={style} className="absolute rounded-md border border-[var(--border)] bg-[var(--surface-card)] text-xs font-semibold text-[#11224E] hover:bg-slate-50 dark:text-white dark:hover:bg-slate-800">+{b.hidden}</button>;
                            const e = b.event;
                            return (
                                <button key={e.id} type="button" onClick={() => onSelect(e.id)} aria-label={spoken(e)} title={spoken(e)} style={style}
                                    className={`absolute flex flex-col items-start overflow-hidden rounded-md px-2 py-1 text-left text-xs leading-tight hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#F87B1B] ${TONE[e.tone].block}`}>
                                    <span className={`w-full font-semibold ${b.height < 45 ? "truncate" : "line-clamp-2"}`}>{e.title}</span>
                                    {b.height >= 45 && <span className="w-full truncate">{clock(e.start)}{e.detail ? `, ${e.detail}` : ""}</span>}
                                </button>
                            );
                        })}
                        {dayKey(d) === dayKey(now) && nowMinute >= from * 60 && nowMinute < to * 60 && (
                            <div aria-hidden className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-[#F87B1B]" style={{ top: y(nowMinute) }}><span className="absolute -left-1 -top-1 h-2.5 w-2.5 rounded-full bg-[#F87B1B]" /></div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}

function MonthGrid({ anchor, dates, byDay, now, onSelect, onOpenDay, onPickDay }: GridProps & { anchor: Date; onPickDay: (d: Date) => void }) {
    const first = monday(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
    const last = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
    const weeks = Math.ceil((Math.round((last.getTime() - first.getTime()) / 86_400_000) + 1) / 7);
    const picked = byDay.get(dayKey(anchor)) ?? [];
    return (
        <>
            <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-card)]">
                <div className="grid grid-cols-7 border-b border-[var(--border)]">
                    {Array.from({ length: 7 }, (_, i) => <span key={i} className="py-2 text-center text-xs font-semibold text-[var(--text-muted)]">{show(addDays(first, i), { weekday: "short" })}</span>)}
                </div>
                <div className="grid grid-cols-7">
                    {Array.from({ length: weeks * 7 }, (_, i) => {
                        const d = addDays(first, i), special = daysOn(dates, d), events = byDay.get(dayKey(d)) ?? [], today = dayKey(d) === dayKey(now), inMonth = d.getMonth() === anchor.getMonth();
                        const number = <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${today ? "bg-[#11224E] text-white dark:bg-[#33508F]" : inMonth ? "text-[#11224E] dark:text-white" : "text-slate-400"}`}>{d.getDate()}</span>;
                        const label = `${show(d, { weekday: "long", day: "numeric", month: "long" })}, ${events.length} ${events.length === 1 ? "class" : "classes"}${special.map((x) => `, ${x.title}`).join("")}`;
                        return (
                            <div key={i} className={`border-[var(--border)] ${i % 7 ? "border-l" : ""} ${i > 6 ? "border-t" : ""} ${inMonth ? "" : "bg-slate-50 dark:bg-slate-900/60"}`}>
                                {/* Phone: dots, with the picked day's classes listed below. */}
                                <button type="button" onClick={() => onPickDay(d)} aria-label={label} aria-pressed={dayKey(d) === dayKey(anchor)}
                                    className={`flex h-14 w-full flex-col items-center gap-1 pt-1 sm:hidden ${dayKey(d) === dayKey(anchor) ? "outline-2 -outline-offset-2 outline-[#F87B1B]" : ""}`}>
                                    {number}
                                    <span className="flex gap-0.5">{special.length > 0 && <span className={`h-1.5 w-3 rounded-full ${special[0].kind === "HOLIDAY" ? "bg-emerald-700" : "bg-violet-700"}`} />}{events.slice(0, 3).map((e) => <span key={e.id} className={`h-1.5 w-1.5 rounded-full ${TONE[e.tone].dot}`} />)}</span>
                                </button>
                                <div className="hidden min-h-[7.25rem] flex-col gap-1 p-1.5 sm:flex">
                                    <button type="button" onClick={() => onOpenDay(d)} aria-label={`Open ${label}`} className="self-start rounded-full hover:bg-slate-100 dark:hover:bg-slate-800">{number}</button>
                                    {special.map((x) => <DayTag key={x.id} day={x} />)}
                                    {events.slice(0, events.length > 3 ? 2 : 3).map((e) => (
                                        <button key={e.id} type="button" onClick={() => onSelect(e.id)} aria-label={spoken(e)} title={spoken(e)} className={`w-full truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium hover:opacity-90 ${TONE[e.tone].block}`}>
                                            <span className="tabular-nums">{clock(e.start)}</span> {e.title}
                                        </button>
                                    ))}
                                    {events.length > 3 && <button type="button" onClick={() => onOpenDay(d)} className="px-1.5 text-left text-[11px] font-semibold text-[var(--text-muted)] hover:underline">+{events.length - 2} more</button>}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
            <section className="sm:hidden" aria-label="Classes on the chosen day">
                <h3 className="mb-2 mt-1 text-sm font-semibold text-[#11224E] dark:text-white">{show(anchor, { weekday: "long", day: "numeric", month: "long" })}</h3>
                {daysOn(dates, anchor).map((x) => <DayTag key={x.id} day={x} className="mb-2 !py-1.5 !text-sm" />)}
                {picked.length === 0 ? <p className="text-sm text-[var(--text-muted)]">No classes on this day.</p> : (
                    <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface-card)]">
                        {picked.map((e) => (
                            <li key={e.id}>
                                <button type="button" onClick={() => onSelect(e.id)} aria-label={spoken(e)} className="flex w-full items-center gap-3 px-3 py-3 text-left">
                                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${TONE[e.tone].dot}`} />
                                    <span className="min-w-0"><span className="block truncate text-sm font-semibold">{e.title}</span><span className="block truncate text-xs text-[var(--text-muted)]">{clock(e.start)}{e.detail ? `, ${e.detail}` : ""}</span></span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </>
    );
}

/** Day, week and month calendar of classes. The page decides what opens when one is chosen. */
export function ClassCalendar({ events, dates = [], now, onSelect }: { events: CalendarEvent[]; dates?: CalendarDay[]; now: Date; onSelect: (id: string) => void }) {
    const [view, setView] = useState<View>("month");
    const [anchor, setAnchor] = useState(() => new Date());
    const byDay = useMemo(() => {
        const map = new Map<string, CalendarEvent[]>();
        for (const e of [...events].sort((a, b) => a.start.getTime() - b.start.getTime() || a.title.localeCompare(b.title))) {
            const k = dayKey(e.start), list = map.get(k);
            if (list) list.push(e); else map.set(k, [e]);
        }
        return map;
    }, [events]);
    const days = view === "day" ? [anchor] : Array.from({ length: 7 }, (_, i) => addDays(monday(anchor), i));
    // Going back from the 31st must land on the last day of a shorter month, not skip it.
    const move = (n: number) => setAnchor((a) => {
        if (view !== "month") return addDays(a, n * (view === "day" ? 1 : 7));
        return new Date(a.getFullYear(), a.getMonth() + n, Math.min(a.getDate(), new Date(a.getFullYear(), a.getMonth() + n + 1, 0).getDate()));
    });
    const title = view === "month" ? show(anchor, { month: "long", year: "numeric" }) : view === "day" ? show(anchor, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
        : `${show(days[0], { day: "numeric", month: "short" })} to ${show(days[6], { day: "numeric", month: "short", year: "numeric" })}`;
    const openDay = (d: Date) => { setAnchor(d); setView("day"); };
    const grid = { dates, byDay, now, onSelect, onOpenDay: openDay };
    const step = "flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[#11224E] hover:bg-slate-50 dark:text-white dark:hover:bg-slate-800";
    return (
        <div className="w-full min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <button type="button" onClick={() => move(-1)} aria-label={`Previous ${view}`} className={step}><ChevronLeft size={16} /></button>
                    <button type="button" onClick={() => move(1)} aria-label={`Next ${view}`} className={step}><ChevronRight size={16} /></button>
                    <button type="button" onClick={() => setAnchor(new Date())} className="h-9 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold text-[#11224E] hover:bg-slate-50 dark:text-white dark:hover:bg-slate-800">Today</button>
                    <h2 aria-live="polite" className="ml-1 text-base font-bold text-[#11224E] sm:text-lg dark:text-white">{title}</h2>
                </div>
                <SegmentedControl value={view} onChange={(v) => setView(v as View)} data={[{ value: "day", label: "Day" }, { value: "week", label: "Week" }, { value: "month", label: "Month" }]} />
            </div>
            {view === "month" ? <MonthGrid {...grid} anchor={anchor} onPickDay={setAnchor} /> : <TimeGrid {...grid} days={days} />}
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[var(--text-muted)]">
                {dates.some((d) => d.kind === "HOLIDAY") && <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-700" />Holiday</li>}
                {dates.some((d) => d.kind !== "HOLIDAY") && <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-violet-700" />Event</li>}
                {Object.values(TONE).map((t) => <li key={t.label} className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-full ${t.dot}`} />{t.label}</li>)}
            </ul>
        </div>
    );
}
