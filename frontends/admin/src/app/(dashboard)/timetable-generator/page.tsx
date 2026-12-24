"use client";
import { useState } from "react";
import { PrintSheet } from "@/components/PrintSheet";
import { Button } from "@/components/ui/Button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Checkbox, NumberInput, Select, TextInput } from "@/components/ui/FormFields";
import { useAdminAction, useAdminData } from "@/hooks/useAdminApi";
import { fmtDate } from "@/lib/format";
import { RoomsPanel, type Room } from "./components/RoomsPanel";
import { TimetableGrid, type Entry } from "./components/TimetableGrid";

interface Lesson { subject: string; teacherId: string | null; mode: string; perWeek: number | "" }
interface Batch { id: string; name: string; students: number; lessons: Lesson[] }
interface Data { rooms: Room[]; teachers: { id: string; name: string }[]; batches: Batch[] }
interface Result { entries: Entry[]; unplaced: { batchId: string; subject: string; count: number; reason: string }[] }

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const tomorrow = () => new Date(Date.now() + 5.5 * 36e5 + 864e5).toISOString().slice(0, 10);

// Kept outside the component so it runs once when the result appears, not on every render.
const scrollToResult = (n: HTMLElement | null) => n?.scrollIntoView({ behavior: "smooth", block: "start" });

export default function TimetableGeneratorPage() {
    const { data, isLoading, mutate } = useAdminData<Data>("/admin/timetable-generator");
    const { run, busy } = useAdminAction();
    const [days, setDays] = useState(DAYS.slice(0, 6));
    const [periods, setPeriods] = useState([{ from: "16:00", to: "17:00" }, { from: "17:00", to: "18:00" }, { from: "18:00", to: "19:00" }]);
    const [perDay, setPerDay] = useState<number | "">(5);
    const [chosen, setChosen] = useState<Record<string, Lesson[]>>({});
    const [result, setResult] = useState<Result | null>(null);
    const [view, setView] = useState<string | null>(null);
    const [startDate, setStartDate] = useState(tomorrow());
    const [confirm, setConfirm] = useState(false);
    const [printing, setPrinting] = useState(false);

    const batches = data?.batches ?? [], teachers = data?.teachers ?? [];
    const batchName = (id: string) => batches.find((b) => b.id === id)?.name ?? "", teacherName = (id: string) => teachers.find((t) => t.id === id)?.name ?? "";
    // Any change to the inputs makes the shown timetable out of date.
    const change = (fn: () => void) => { fn(); setResult(null); };
    const setLesson = (id: string, i: number, p: Partial<Lesson>) => change(() => setChosen((c) => ({ ...c, [id]: c[id].map((l, n) => (n === i ? { ...l, ...p } : l)) })));
    const lessons = Object.entries(chosen).flatMap(([batchId, ls]) => ls.map((l) => ({ batchId, ...l })));
    const incomplete = lessons.length === 0 || lessons.some((l) => !l.subject.trim() || !l.teacherId || !l.perWeek);

    const make = async () => {
        const res = await run("POST", "/admin/timetable-generator/preview", { days: DAYS.filter((d) => days.includes(d)), periods, maxPerTeacherDay: perDay, lessons });
        if (res) { setResult(res); setView(null); }
    };
    const save = async () => {
        const res = await run("POST", "/admin/timetable-generator/apply", { startDate, entries: result!.entries }, "Timetable saved. Students and teachers have been told.");
        setConfirm(false);
        if (res) { setResult(null); setChosen({}); mutate(); }
    };
    const shown = (result?.entries ?? []).filter((e) => !view || e.batchId === view || e.teacherId === view);
    const grid = <TimetableGrid entries={shown} days={DAYS.filter((d) => days.includes(d))} periods={[...periods].sort((a, b) => a.from.localeCompare(b.from))} batchName={batchName} teacherName={teacherName} />;

    return (
        <div className="mx-auto w-full max-w-[1280px] space-y-6 p-6">
            <div className="grid items-start gap-6 lg:grid-cols-2">
                <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700">
                    <h2 className="font-bold text-[#11224E]">Days and times</h2>
                    <div className="flex flex-wrap gap-x-5 gap-y-2">{DAYS.map((d) => <Checkbox key={d} label={d[0].toUpperCase() + d.slice(1)} checked={days.includes(d)} onChange={(on) => change(() => setDays((x) => (on ? [...x, d] : x.filter((y) => y !== d))))} />)}</div>
                    <ul className="space-y-2">{periods.map((p, i) => (
                        <li key={i} className="flex items-end gap-2">
                            <TextInput label={i === 0 ? "From" : undefined} type="time" value={p.from} onChange={(from) => change(() => setPeriods((x) => x.map((y, n) => (n === i ? { ...y, from } : y))))} />
                            <TextInput label={i === 0 ? "To" : undefined} type="time" value={p.to} onChange={(to) => change(() => setPeriods((x) => x.map((y, n) => (n === i ? { ...y, to } : y))))} />
                            <Button size="sm" variant="subtle" color="red" disabled={periods.length === 1} onClick={() => change(() => setPeriods((x) => x.filter((_, n) => n !== i)))}>Remove</Button>
                        </li>
                    ))}</ul>
                    <Button size="sm" variant="outline" onClick={() => change(() => setPeriods((x) => [...x, { from: x[x.length - 1].to, to: "" }]))}>Add a class time</Button>
                    <NumberInput className="max-w-[16rem]" label="Most classes a day for one teacher" min={1} max={12} value={perDay} onChange={(v) => change(() => setPerDay(v))} />
                </section>
                <RoomsPanel rooms={data?.rooms ?? []} onChanged={() => { setResult(null); mutate(); }} />
            </div>

            <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700">
                <h2 className="font-bold text-[#11224E]">Batches</h2>
                <p className="text-sm text-[var(--text-muted)]">Choose the batches to arrange. Other batches keep their timetable, and the new one is made around them.</p>
                {isLoading ? <p role="status" className="py-6 text-sm">Loading...</p> : batches.length === 0 ? <p className="py-6 text-sm">Create a batch first.</p> : (
                    <ul className="mt-4 divide-y divide-slate-100">{batches.map((b) => (
                        <li key={b.id} className="space-y-3 py-4">
                            <Checkbox label={`${b.name} (${b.students} students)`} checked={!!chosen[b.id]} onChange={(on) => change(() => setChosen((c) => { const n = { ...c }; if (on) n[b.id] = b.lessons; else delete n[b.id]; return n; }))} />
                            {chosen[b.id]?.map((l, i) => (
                                <div key={i} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_7rem_9rem_auto]">
                                    <TextInput label="Subject" value={l.subject} onChange={(subject) => setLesson(b.id, i, { subject })} />
                                    <Select label="Teacher" value={l.teacherId} onChange={(teacherId) => setLesson(b.id, i, { teacherId })} data={teachers.map((t) => ({ value: t.id, label: t.name }))} />
                                    <NumberInput label="A week" min={1} max={14} value={l.perWeek} onChange={(perWeek) => setLesson(b.id, i, { perWeek })} />
                                    <Select label="Where" value={l.mode} onChange={(mode) => setLesson(b.id, i, { mode: mode ?? "ONLINE" })} data={[{ value: "ONLINE", label: "Online" }, { value: "OFFLINE", label: "In a room" }]} />
                                    <Button size="sm" variant="subtle" color="red" disabled={chosen[b.id].length === 1} onClick={() => change(() => setChosen((c) => ({ ...c, [b.id]: c[b.id].filter((_, n) => n !== i) })))}>Remove</Button>
                                </div>
                            ))}
                            {chosen[b.id] && <Button size="xs" variant="outline" onClick={() => change(() => setChosen((c) => ({ ...c, [b.id]: [...c[b.id], { subject: "", teacherId: null, mode: "ONLINE", perWeek: 3 }] })))}>Add a subject</Button>}
                        </li>
                    ))}</ul>
                )}
                <div className="mt-4 flex justify-end"><Button loading={!!busy && !confirm} disabled={incomplete || days.length === 0} onClick={make}>{result ? "Try another arrangement" : "Make timetable"}</Button></div>
            </section>

            {result && (
                <section ref={scrollToResult} className="scroll-mt-32 space-y-4" aria-label="New timetable">
                    {result.unplaced.length > 0 ? (
                        <div role="alert" className="rounded-xl border border-slate-200 bg-white p-5 text-sm dark:border-slate-700"><p className="font-bold">Some classes did not fit</p><ul className="mt-2 list-disc space-y-1 pl-5">{result.unplaced.map((u) => <li key={u.batchId + u.subject}>{batchName(u.batchId)}, {u.subject}: {u.count} a week. {u.reason}</li>)}</ul><p className="mt-2">Add a day, class time or room, or ask for fewer classes a week.</p></div>
                    ) : <p role="status" className="text-sm font-semibold">All {result.entries.length} classes fit, with no clashes.</p>}
                    <div className="flex flex-wrap items-end justify-between gap-3">
                        <Select className="w-72" label="Show" placeholder="Everyone" clearable value={view} onChange={setView} data={[...Object.keys(chosen).map((id) => ({ value: id, label: batchName(id) })), ...[...new Set(result.entries.map((e) => e.teacherId))].map((id) => ({ value: id, label: `${teacherName(id)} (teacher)` }))]} />
                        <div className="flex items-end gap-2"><Button variant="outline" onClick={() => setPrinting(true)}>Print</Button><TextInput label="Start from" type="date" value={startDate} onChange={setStartDate} /><Button disabled={result.entries.length === 0 || startDate < tomorrow()} onClick={() => setConfirm(true)}>Use this timetable</Button></div>
                    </div>
                    {grid}
                </section>
            )}
            <ConfirmModal opened={confirm} onClose={() => setConfirm(false)} title="Use this timetable" loading={!!busy} confirmLabel="Save timetable" onConfirm={save}
                message={`From ${startDate ? fmtDate(startDate) : ""}, this replaces the upcoming classes of ${Object.keys(chosen).length} batches, including any moved to another day or given to a substitute.${result?.unplaced.length ? " Classes that did not fit will not be scheduled." : ""} Earlier classes stay as they are.`} />
            {printing && <PrintSheet onDone={() => setPrinting(false)}><h1 style={{ fontSize: "18px", fontWeight: 700, marginBottom: "12px" }}>SRCC timetable{view ? `: ${batchName(view) || teacherName(view)}` : ""}</h1>{grid}</PrintSheet>}
        </div>
    );
}
