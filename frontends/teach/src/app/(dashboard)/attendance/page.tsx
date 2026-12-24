"use client";
import { useScreen } from "@/hooks/useScreen";
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import useSWR from "swr";
import { DoubleCheckMark, UserCircle1 } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { Button } from "@/components/ui/Button";
import { PageTransition } from "@/modules/teacher/components";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { apiFetch } from "@/lib/portal";
import { useNotifications } from "@/lib/toast";
import { useTeacherData } from "@/hooks/useTeacherApi";
import { ScanCardsModal } from "./components/ScanCardsModal";
import { FaceScanModal } from "./components/FaceScanModal";
import { ClassRail } from "./components/ClassRail";
import { RollMatrix, ROLL_COLUMNS, type RollStatus } from "./components/RollMatrix";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

export default function AttendancePage() {
    const { classes, session } = useTeacher();
    const notifications = useNotifications();
    const token = session?.access_token || "";

    const sortedClasses = useMemo(
        () => [...classes].sort((a, b) => new Date(b.scheduledFor).getTime() - new Date(a.scheduledFor).getTime()),
        [classes],
    );
    const [classId, setClassId] = useState<string | null>(null);
    useEffect(() => {
        if (!classId && sortedClasses.length > 0) {
            const asked = new URLSearchParams(window.location.search).get("class");
            const match = asked && sortedClasses.find((c) => c.id === asked || c.classId === asked);
            if (match) return setClassId(match.id);
            const nowMs = Date.now();
            setClassId((sortedClasses.find((c) => new Date(c.scheduledFor).getTime() <= nowMs) ?? sortedClasses[0]).id);
        }
    }, [sortedClasses, classId]);

    const { data, isLoading, mutate } = useSWR(
        classId && token ? [`/classes/${classId}/roll-call`, token] : null,
        swrFetcher,
    );

    const [draft, setDraft] = useState<Record<string, RollStatus>>({});
    // Which class has unsaved marks: a background refresh must not wipe them.
    const unsaved = useRef<string | null>(null);
    useEffect(() => {
        if (data?.students && unsaved.current !== classId) {
            unsaved.current = null;
            const next: Record<string, RollStatus> = {};
            for (const s of data.students) if (s.status) next[s.id] = s.status;
            setDraft(next);
        }
    }, [data, classId]);

    const [saving, setSaving] = useState(false);
    const [scan, setScan] = useScreen<"card" | "face" | null>("scan", null);
    const { data: face } = useTeacherData<{ enabled: boolean; enrolled: string[] }>(classId ? `/classes/${classId}/face-status` : null);
    const mark = useCallback((id: string, status: RollStatus) => { unsaved.current = classId; setDraft((prev) => ({ ...prev, [id]: status })); }, [classId]);

    const students: { id: string; fullName: string; status: RollStatus | null; admissionNumber: string | null }[] = data?.students || [];
    const markedCount = Object.keys(draft).length;
    const presentCount = Object.values(draft).filter((s) => s === "PRESENT" || s === "LATE").length;
    const rate = markedCount > 0 ? Math.round((presentCount / markedCount) * 100) : 0;
    const tally = ROLL_COLUMNS.map((c) => ({ ...c, n: Object.values(draft).filter((s) => s === c.status).length }));
    const activeClass = sortedClasses.find((c) => c.id === classId);

    const markAllPresent = () => {
        const next: Record<string, RollStatus> = { ...draft };
        for (const s of students) if (!next[s.id]) next[s.id] = "PRESENT";
        unsaved.current = classId;
        setDraft(next);
    };

    const handleSave = async () => {
        if (!classId || !token) return;
        const records = Object.entries(draft).map(([studentId, status]) => ({ studentId, status }));
        if (records.length === 0) {
            notifications.show({ title: "Nothing to save", message: "Mark at least one student first.", color: "gray" });
            return;
        }
        setSaving(true);
        try {
            const res = await apiFetch(`/classes/${classId}/roll-call`, token, {
                method: "POST",
                body: JSON.stringify({ records }),
            });
            if (!res.success) throw new Error(res.error || "Failed to save attendance");
            notifications.show({ title: "Saved", message: `Attendance recorded for ${records.length} student${records.length === 1 ? "" : "s"}.`, color: "teal" });
            unsaved.current = null;
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <PageTransition>
            <PageShell title="Attendance" icon={<DoubleCheckMark size={20} />}>
                <div className="flex-1 p-4 sm:p-6 max-w-[1280px] mx-auto w-full">
                    {sortedClasses.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-24 text-center text-sm text-slate-500">
                            No classes yet - schedule one to take roll-call.
                        </div>
                    ) : (
                        <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start">
                            <ClassRail classes={sortedClasses} selectedId={classId} onSelect={setClassId} />

                            <section aria-label="Roll sheet" className="min-w-0 space-y-4">
                                {activeClass && (
                                    <div>
                                        <h2 className="text-xl font-bold text-[#11224E] dark:text-white">{activeClass.title}</h2>
                                        <p className="mt-1 text-sm text-slate-500">
                                            {new Date(activeClass.scheduledFor).toLocaleDateString("en-IN", { weekday: "long", month: "long", day: "numeric" })}
                                        </p>
                                    </div>
                                )}

                                {isLoading ? (
                                    <div className="flex justify-center py-20">
                                        <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                                    </div>
                                ) : students.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-16 text-center">
                                        <UserCircle1 size={32} className="text-slate-300 mb-3" />
                                        <p className="text-sm text-slate-500">No students enrolled in this class.</p>
                                    </div>
                                ) : (
                                    <>
                                        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3.5">
                                            <p className="text-sm text-slate-500">
                                                <span className="text-2xl font-bold tabular-nums text-[#11224E] dark:text-white">{rate}%</span>
                                                <span className="ml-2">attended · {markedCount}/{students.length} marked</span>
                                            </p>
                                            <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                                                {tally.map((t) => (
                                                    <li key={t.status} className="flex items-center gap-1.5">
                                                        <span className={`h-2.5 w-2.5 rounded-full border ${t.fill}`} aria-hidden />
                                                        {t.label} <span className="font-bold tabular-nums text-slate-900 dark:text-white">{t.n}</span>
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>

                                        <div className="flex flex-wrap gap-3">
                                            <Button variant="outline" onClick={() => setScan("card")}>Scan ID cards</Button>
                                            {face?.enabled && <Button variant="outline" onClick={() => setScan("face")}>Face scan</Button>}
                                        </div>

                                        <RollMatrix
                                            students={students}
                                            draft={draft}
                                            onMark={mark}
                                        />

                                        <div className="flex flex-wrap justify-end gap-3">
                                            <Button variant="outline" onClick={markAllPresent}>
                                                Mark unmarked present
                                            </Button>
                                            <Button color="primary" loading={saving} onClick={handleSave}>
                                                Save attendance
                                            </Button>
                                        </div>
                                    </>
                                )}
                            </section>
                        </div>
                    )}
                </div>
            </PageShell>
            {scan === "card" && <ScanCardsModal students={students} onMark={mark} onClose={() => setScan(null)} />}
            {scan === "face" && classId && <FaceScanModal classId={classId} students={students} enrolled={face?.enrolled ?? []} onMark={mark} onClose={() => setScan(null)} />}
        </PageTransition>
    );
}
