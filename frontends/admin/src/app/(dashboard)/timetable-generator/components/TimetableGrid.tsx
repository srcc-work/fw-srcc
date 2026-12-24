export interface Entry { batchId: string; subject: string; teacherId: string; mode: "ONLINE" | "OFFLINE"; day: string; from: string; to: string; room: string | null }
const cap = (d: string) => d[0].toUpperCase() + d.slice(1);

/** Days across, class times down. Used on screen and in print. */
export function TimetableGrid({ entries, days, periods, batchName, teacherName }: { entries: Entry[]; days: string[]; periods: { from: string; to: string }[]; batchName: (id: string) => string; teacherName: (id: string) => string }) {
    return (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-700">
            <table className="w-full min-w-[720px] border-collapse text-sm text-[#11224E]">
                <thead><tr className="border-b border-slate-200 dark:border-slate-700"><th scope="col" className="w-28 p-3 text-left">Time</th>{days.map((d) => <th key={d} scope="col" className="p-3 text-left">{cap(d)}</th>)}</tr></thead>
                <tbody>
                    {periods.map((p) => (
                        <tr key={p.from} className="border-b border-slate-100 align-top last:border-0">
                            <th scope="row" className="p-3 text-left font-semibold tabular-nums">{p.from} to {p.to}</th>
                            {days.map((d) => (
                                <td key={d} className="p-2">
                                    <ul className="space-y-2">{entries.filter((e) => e.day === d && e.from === p.from).map((e) => (
                                        <li key={e.batchId + e.subject} className="rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                                            <p className="font-semibold">{e.subject}</p><p className="text-xs">{batchName(e.batchId)}</p><p className="text-xs">{teacherName(e.teacherId)}</p><p className="text-xs font-semibold">{e.room ?? "Online"}</p>
                                        </li>
                                    ))}</ul>
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
