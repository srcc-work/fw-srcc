"use client";
// Identical in teach, class and admin: change all three.
import { useState } from "react";
import { Printer } from "@tailgrids/icons";
import { PrintSheet } from "@/components/PrintSheet";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Panel } from "@/components/ui/Panel";
import { StatGrid, StatTile } from "@/components/ui/StatTile";
import { usePortalData } from "@/hooks/usePortalApi";
import { addDays, dateRangeLabel, fmtDate, isoToday } from "@/lib/format";
import { Tabs } from "./Page";

interface Card {
    student: { id: string; name: string; admissionNumber: string | null; batches: string[] }; from: string; to: string;
    attendance: { present: number; late: number; absent: number; excused: number; percent: number | null }; averageMarks: number | null; homework: { given: number; sent: number };
    subjects: { name: string; attendance: number | null; tests: number; marks: number | null }[];
    tests: { id: string; title: string; subject: string; score: number | null; maxScore: number; on: number | null }[];
    topics: { topic: string; subject: string; asked: number; percent: number }[];
}
const pct = (n: number | null) => (n == null ? "-" : `${n}%`);
const PERIODS = [{ value: "30", label: "Last month" }, { value: "90", label: "Last 3 months" }, { value: "180", label: "Last 6 months" }, { value: "365", label: "Last year" }];

const Bar = ({ value }: { value: number | null }) => <span className="block h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"><span className="block h-full rounded-full bg-[#F87B1B]" style={{ width: `${value ?? 0}%` }} /></span>;

/** Attendance, marks, homework and topics of one student. Without `studentId`: the student's own. */
export function ReportCard({ studentId }: { studentId?: string }) {
    const [days, setDays] = useState("180");
    const [printing, setPrinting] = useState(false);
    const today = isoToday();
    const { data, error, mutate } = usePortalData<Card>(`${studentId ? `/report-cards/${studentId}` : "/student/report-card"}?from=${addDays(today, -Number(days))}&to=${today}`);
    if (error && !data) return <EmptyState pose="lost" title="The report card could not be loaded" description={error.message} action={<Button onClick={() => mutate()}>Try again</Button>} />;
    if (!data) return <div role="status" className="flex justify-center py-16"><span className="size-8 animate-spin rounded-full border-2 border-slate-200 border-t-[#F87B1B] dark:border-slate-700 dark:border-t-[#F87B1B]" /><span className="sr-only">Loading</span></div>;
    const a = data.attendance, weak = data.topics.filter((t) => t.percent < 60).slice(0, 6), strong = data.topics.filter((t) => t.percent >= 75).sort((x, y) => y.percent - x.percent).slice(0, 6);
    const cell = "px-3 py-2.5 text-sm";
    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Tabs label="Period" value={days} onChange={setDays} items={PERIODS} />
                <Button leftSection={<Printer size={16} />} variant="outline" onClick={() => setPrinting(true)}>Print or save as PDF</Button>
            </div>
            <StatGrid>
                <StatTile label="Attendance" value={pct(a.percent)} hint={`${a.present + a.late} came, ${a.absent} missed`} />
                <StatTile label="Average marks" value={pct(data.averageMarks)} hint={data.tests.length === 1 ? "1 test" : `${data.tests.length} tests`} />
                <StatTile label="Homework handed in" value={data.homework.given ? `${data.homework.sent} of ${data.homework.given}` : "-"} hint="With a due date that has passed" />
            </StatGrid>
            <Panel title="By subject">
                {data.subjects.length === 0 ? <p className="text-sm text-slate-500 dark:text-slate-400">Not in any batch yet.</p> : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">{data.subjects.map((s) => (
                        <li key={s.name} className="grid grid-cols-2 items-center gap-x-5 gap-y-2 py-3 sm:grid-cols-[1fr_10rem_10rem]">
                            <span className="col-span-2 break-words text-sm font-semibold sm:col-span-1">{s.name}</span>
                            {([["Attendance", s.attendance], ["Marks", s.marks]] as const).map(([label, v]) => <span key={label}><span className="mb-1 flex justify-between text-xs text-slate-500 dark:text-slate-400"><span>{label}</span><span className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">{pct(v)}</span></span><Bar value={v} /></span>)}
                        </li>
                    ))}</ul>
                )}
            </Panel>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                {([["Topics to work on", weak, "No weak topics found in this period."], ["Strong topics", strong, "Answer more test questions to see these."]] as const).map(([title, list, none]) => (
                    <Panel key={title} title={title}>{list.length === 0 ? <p className="text-sm text-slate-500 dark:text-slate-400">{data.topics.length ? none : "Topics show once tests have at least three questions on the same topic."}</p> : <ul className="space-y-3">{list.map((t) => <li key={t.subject + t.topic}><span className="mb-1 flex justify-between gap-3 text-sm"><span className="min-w-0 break-words">{t.topic} <span className="text-xs text-slate-500 dark:text-slate-400">{t.subject}</span></span><span className="shrink-0 font-semibold tabular-nums">{t.percent}%</span></span><Bar value={t.percent} /></li>)}</ul>}</Panel>
                ))}
            </div>
            <Panel title="Tests">
                {data.tests.length === 0 ? <p className="text-sm text-slate-500 dark:text-slate-400">No tests in this period.</p> : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">{data.tests.map((t) => <li key={t.id} className="flex items-center justify-between gap-4 py-2.5 text-sm"><span className="min-w-0"><span className="block break-words font-semibold">{t.title}</span><span className="text-xs text-slate-500 dark:text-slate-400">{[t.subject, t.on && fmtDate(new Date(t.on).toISOString())].filter(Boolean).join(", ")}</span></span><span className="shrink-0 font-semibold tabular-nums">{t.score == null ? "Not marked" : `${t.score} / ${t.maxScore}`}</span></li>)}</ul>
                )}
            </Panel>
            {printing && (
                <PrintSheet onDone={() => setPrinting(false)}>
                    <div style={{ color: "#11224E", fontSize: 13 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 14, borderBottom: "2px solid #11224E", paddingBottom: 14 }}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src="/logo.png" alt="" style={{ height: 52 }} />
                            <div><p style={{ fontSize: 22, fontWeight: 800 }}>Report card</p><p>{dateRangeLabel(data.from, data.to)}</p></div>
                        </div>
                        <p style={{ marginTop: 14, fontSize: 16, fontWeight: 700 }}>{data.student.name}</p>
                        <p>{[data.student.admissionNumber && `Admission number ${data.student.admissionNumber}`, data.student.batches.join(", ")].filter(Boolean).join(" | ")}</p>
                        <p style={{ margin: "14px 0" }}>Attendance {pct(a.percent)} ({a.present} present, {a.late} late, {a.absent} absent, {a.excused} excused). Average marks {pct(data.averageMarks)}. Homework handed in {data.homework.sent} of {data.homework.given}.</p>
                        {([["By subject", ["Subject", "Attendance", "Tests", "Marks"], data.subjects.map((s) => [s.name, pct(s.attendance), s.tests, pct(s.marks)])], ["Tests", ["Test", "Subject", "Date", "Marks"], data.tests.map((t) => [t.title, t.subject, t.on ? fmtDate(new Date(t.on).toISOString()) : "-", t.score == null ? "-" : `${t.score} / ${t.maxScore}`])]] as [string, string[], (string | number)[][]][]).map(([title, head, rows]) => rows.length > 0 && (
                            <table key={title} style={{ width: "100%", borderCollapse: "collapse", marginTop: 12 }}>
                                <caption style={{ textAlign: "left", fontWeight: 700, padding: "6px 0" }}>{title}</caption>
                                <thead><tr>{head.map((h) => <th key={h} className={cell} style={{ textAlign: "left", border: "1px solid #CBD5E1" }}>{h}</th>)}</tr></thead>
                                <tbody>{rows.map((r, i) => <tr key={i} style={{ breakInside: "avoid" }}>{r.map((c, n) => <td key={n} className={cell} style={{ border: "1px solid #CBD5E1" }}>{c}</td>)}</tr>)}</tbody>
                            </table>
                        ))}
                        {weak.length > 0 && <p style={{ marginTop: 14 }}><b>Topics to work on:</b> {weak.map((t) => t.topic).join(", ")}</p>}
                        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 64, breakInside: "avoid" }}><span>Class teacher</span><span>Parent or guardian</span><span>Principal</span></div>
                    </div>
                </PrintSheet>
            )}
        </div>
    );
}
