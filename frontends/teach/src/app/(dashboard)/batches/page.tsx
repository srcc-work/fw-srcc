"use client";

import React, { useMemo, useState } from "react";
import useSWR from "swr";
import { Select } from "@/components/ui/FormFields";
import { Book4 } from "@tailgrids/icons";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { apiFetch } from "@/lib/portal";
import { PageTransition } from "@/modules/teacher/components";
import { useRouter } from "next/navigation";
import { useChat } from "@/hooks/useChat";
import { StudentProfileModal } from "@/components/StudentProfileModal";
import { BatchCard } from "./components/BatchCard";
import { deriveBatchLiveState } from "@/lib/batchLiveState";

const swrFetcher = async ([url, token]: [string, string]) =>
    apiFetch(url, token);

import { PageShell } from "@/components/PageShell";

export default function TeacherBatchesPage() {
    const { session, classes } = useTeacher();
    const token = session?.access_token || "";
    const router = useRouter();

    const { startDirectMessage } = useChat();
    const [startingDm, setStartingDm] = useState<string | null>(null);
    const [selectedStudent, setSelectedStudent] = useState<any | null>(null);
    const [subjectFilter, setSubjectFilter] = useState<string | null>(null);
    const [gradeFilter, setGradeFilter] = useState<string | null>(null);

    const handleMessageStudent = async (studentId: string) => {
        setStartingDm(studentId);
        try {
            const convId = await startDirectMessage(studentId);
            if (convId) {
                router.push(`/chat`);
            }
        } finally {
            setStartingDm(null);
        }
    };

    const { data, isLoading } = useSWR(
        token ? ["/teacher/batches", token] : null,
        swrFetcher,
    );

    const batches = data?.batches || [];

    const subjectOptions = useMemo(
        () => Array.from(new Set(batches.map((b: any) => b.subject).filter(Boolean))) as string[],
        [batches],
    );
    const gradeOptions = useMemo(
        () => Array.from(new Set(batches.map((b: any) => b.grade).filter(Boolean))) as string[],
        [batches],
    );

    const filteredBatches = useMemo(
        () =>
            batches.filter(
                (b: any) =>
                    (!subjectFilter || b.subject === subjectFilter) &&
                    (!gradeFilter || b.grade === gradeFilter),
            ),
        [batches, subjectFilter, gradeFilter],
    );

    return (
        <PageTransition>
            <PageShell
                title="My Batches"
                icon={<Book4 size={20} />}
                actions={
                    batches.length > 0 ? (
                        <div className="flex items-center gap-3">
                            <Select
                                placeholder="Subject: All"
                                data={subjectOptions}
                                value={subjectFilter}
                                onChange={setSubjectFilter}
                                clearable
                                style={{ width: 160 }}
                            />
                            <Select
                                placeholder="Grade: All"
                                data={gradeOptions}
                                value={gradeFilter}
                                onChange={setGradeFilter}
                                clearable
                                style={{ width: 140 }}
                            />
                        </div>
                    ) : undefined
                }
            >
                <div className="w-full p-6">
                    {isLoading && (
                        <div className="flex justify-center py-20">
                            <div className="w-9 h-9 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin" />
                        </div>
                    )}

                    {!isLoading && batches.length === 0 && (
                        <div className="flex justify-center py-20 rounded-md border-2 border-dashed border-slate-300 dark:border-slate-700">
                            <div className="flex flex-col items-center gap-2.5">
                                <div className="w-16 h-16 rounded-full flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-500">
                                    <Book4 size={32} />
                                </div>
                                <h3 className="text-lg font-semibold">No batches yet</h3>
                                <p className="text-sm text-slate-500 text-center mb-2" style={{ maxWidth: 400 }}>
                                    You have no active batches yet. The admin
                                    team will assign you a batch - it&apos;ll show
                                    up here once scheduled.
                                </p>
                            </div>
                        </div>
                    )}

                    {!isLoading && batches.length > 0 && filteredBatches.length === 0 && (
                        <div className="flex justify-center py-16">
                            <p className="text-sm text-slate-500">No batches match these filters.</p>
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                        {filteredBatches.map((batch: any) => (
                            <BatchCard
                                key={batch.id}
                                batch={batch}
                                live={deriveBatchLiveState(classes, batch.id)}
                                startingDm={startingDm}
                                onSelectStudent={setSelectedStudent}
                                onMessageStudent={handleMessageStudent}
                            />
                        ))}
                    </div>

                    <StudentProfileModal
                        userId={selectedStudent?.id || ""}
                        opened={!!selectedStudent}
                        onClose={() => setSelectedStudent(null)}
                        token={token}
                    />
                </div>
            </PageShell>
        </PageTransition>
    );
}
