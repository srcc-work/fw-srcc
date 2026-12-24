export type Scope = "YEARLY" | "MONTHLY" | "WEEKLY" | "DAILY";
const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (s: string) => new Date(`${s}T00:00:00Z`);

/** The planning period containing `day`. Years run April to March; weeks Monday to Sunday. */
export function periodFor(scope: Scope, day: string): { start: string; end: string } {
    const d = utc(day), y = d.getUTCFullYear(), m = d.getUTCMonth();
    if (scope === "DAILY") return { start: day, end: day };
    if (scope === "MONTHLY") return { start: iso(new Date(Date.UTC(y, m, 1))), end: iso(new Date(Date.UTC(y, m + 1, 0))) };
    if (scope === "YEARLY") { const s = m >= 3 ? y : y - 1; return { start: `${s}-04-01`, end: `${s + 1}-03-31` }; }
    const start = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000);
    return { start: iso(start), end: iso(new Date(start.getTime() + 6 * 86_400_000)) };
}

/** Any day inside the next (+1) or previous (-1) period. */
export function shiftPeriod(scope: Scope, day: string, by: 1 | -1): string {
    const p = periodFor(scope, day);
    return iso(new Date(utc(by === 1 ? p.end : p.start).getTime() + by * 86_400_000));
}

export function periodLabel(scope: Scope, day: string): string {
    const { start, end } = periodFor(scope, day);
    const f = (s: string, o: Intl.DateTimeFormatOptions) => utc(s).toLocaleDateString("en-IN", { ...o, timeZone: "UTC" });
    if (scope === "DAILY") return f(start, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    if (scope === "MONTHLY") return f(start, { month: "long", year: "numeric" });
    if (scope === "YEARLY") return `April ${start.slice(0, 4)} to March ${end.slice(0, 4)}`;
    return `${f(start, { day: "numeric", month: "short" })} to ${f(end, { day: "numeric", month: "short", year: "numeric" })}`;
}
