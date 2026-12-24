"use client";

import { useScreen } from "@/hooks/useScreen";
import React, { useMemo, useState } from "react";
import useSWR from "swr";
import { Book4, OpenBook } from "@tailgrids/icons";
import { supabase, apiFetch } from "@/lib/portal";
import { Select } from "@/components/ui/FormFields";
import { EmptyState } from "@/components/ui/EmptyState";
import { useNotifications } from "@/lib/toast";
import { useChat } from "@/hooks/useChat";
import { useHighlightFromQuery } from "@/hooks/useHighlightFromQuery";
import { useStudent } from "@/modules/student/StudentContext";
import { TeacherProfileModal } from "@/components/TeacherProfileModal";
import { ApiErrorState } from "@/components/ApiErrorState";
import { CohortPanel } from "./CohortPanel";
import { PaymentSuccessModal } from "@/components/PaymentSuccessModal";
import { useRouter } from "next/navigation";

const fetchBatches = async () => {
    const { data } = await supabase.getSession();
    if (!data.session) return [];
    const res = await apiFetch("/student/batches", data.session.access_token);
    return res.batches || [];
};

const fetchPayments = async () => {
    const { data } = await supabase.getSession();
    if (!data.session) return [];
    const res = await apiFetch("/student/payments", data.session.access_token);
    return res.payments || [];
};

const fetchFeePlans = async () => {
    const { data } = await supabase.getSession();
    if (!data.session) return [];
    const res = await apiFetch("/student/fee-plans", data.session.access_token);
    return res.feePlans || [];
};

export function MyBatchesTab() {
    const { data: batches, error, isLoading } = useSWR("/student/batches", fetchBatches);
    const { data: payments, mutate: mutatePayments } = useSWR("/student/payments", fetchPayments);
    const { data: feePlans } = useSWR("/student/fee-plans", fetchFeePlans);
    const paymentsByBatch = new Map<string, any>((payments || []).map((p: any) => [p.batchId, p] as [string, any]));
    // Per-batch block reason, derived client-side - a plan only carries a
    // user-facing block reason once its cron pass has flagged an installment
    // BLOCKED (see feeAccessGuard.ts), so absence here just means "not blocked".
    const feeBlockByBatch = new Map(
        (feePlans || [])
            .filter((p: any) => {
                if (p.status !== "ACTIVE") return false;
                if (p.overrideUntil && new Date(p.overrideUntil).getTime() > Date.now()) return false; // mirrors feeAccessGuard.ts
                return p.installments?.some((i: any) => i.status === "BLOCKED");
            })
            .map((p: any) => {
                const blockedInstallment = p.installments.find((i: any) => i.status === "BLOCKED");
                return [
                    p.batchId,
                    `Installment ${blockedInstallment.installmentNumber} overdue - pay to restore access.`,
                ];
            }),
    );
    const { session, classes } = useStudent();
    const router = useRouter();
    const notifications = useNotifications();
    useHighlightFromQuery("batch");

    const { startDirectMessage } = useChat();
    const [startingDm, setStartingDm] = useState<string | null>(null);
    const [selectedTeacher, setSelectedTeacher] = useScreen<any | null>("teacher", null);
    const [payingId, setPayingId] = useState<string | null>(null);
    const [successModalOpened, setSuccessModalOpened] = useState(false);

    const [subjectFilter, setSubjectFilter] = useState<string | null>(null);
    const [gradeFilter, setGradeFilter] = useState<string | null>(null);

    const subjectOptions = useMemo(
        () => Array.from(new Set((batches || []).map((b: any) => b.subject).filter(Boolean))) as string[],
        [batches],
    );
    const gradeOptions = useMemo(
        () => Array.from(new Set((batches || []).map((b: any) => b.grade).filter(Boolean))) as string[],
        [batches],
    );
    const teacherCount = useMemo(
        () => new Set((batches || []).map((b: any) => b.teacher?.id).filter(Boolean)).size,
        [batches],
    );
    const nextClass = useMemo(() => {
        const now = Date.now();
        return (classes || [])
            .filter((c: any) => new Date(c.scheduledFor).getTime() > now)
            .sort((a: any, b: any) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime())[0];
    }, [classes]);
    const filteredBatches = useMemo(
        () =>
            (batches || []).filter(
                (b: any) =>
                    (!subjectFilter || b.subject === subjectFilter) &&
                    (!gradeFilter || b.grade === gradeFilter),
            ),
        [batches, subjectFilter, gradeFilter],
    );

    const cohorts = useMemo(() => {
        const map = new Map<string, { key: string; name: string; batches: any[] }>();
        for (const b of filteredBatches) {
            const key = `${b.name}|${b.sectionName || ""}`;
            if (!map.has(key)) map.set(key, { key, name: b.sectionName ? `${b.name} - ${b.sectionName}` : b.name, batches: [] });
            map.get(key)!.batches.push(b);
        }
        return Array.from(map.values());
    }, [filteredBatches]);

    const handlePay = async (paymentId: string) => {
        if (!session?.access_token) return;
        setPayingId(paymentId);
        try {
            await apiFetch(`/student/payments/${paymentId}/pay`, session.access_token, { method: "POST" });
            setSuccessModalOpened(true);
            mutatePayments();
        } catch (err: any) {
            notifications.show({ title: "Payment failed", message: err.message, color: "red" });
        } finally {
            setPayingId(null);
        }
    };

    const handleMessageTeacher = async (teacherId: string) => {
        setStartingDm(teacherId);
        try {
            const convId = await startDirectMessage(teacherId);
            if (convId) {
                router.push(`/chat`);
            }
        } finally {
            setStartingDm(null);
        }
    };

    return (
        <div className="w-full">
            {!error && !isLoading && (batches?.length || 0) > 0 && (
                <p className="mb-5 text-sm text-slate-500">
                    <span className="font-semibold text-[#11224E] dark:text-white">{cohorts.length}</span> class{cohorts.length === 1 ? "" : "es"}
                    {" · "}
                    <span className="font-semibold text-[#11224E] dark:text-white">{subjectOptions.length}</span> subject{subjectOptions.length === 1 ? "" : "s"}
                    {" · "}
                    <span className="font-semibold text-[#11224E] dark:text-white">{teacherCount}</span> faculty
                    {nextClass && (
                        <>
                            {" · next class "}
                            <span className="font-semibold text-[#11224E] dark:text-white">
                                {new Date(nextClass.scheduledFor).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })},{" "}
                                {new Date(nextClass.scheduledFor).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                            </span>
                        </>
                    )}
                </p>
            )}

            {error ? (
                <ApiErrorState onRetry={() => mutatePayments()} />
            ) : isLoading ? (
                <div className="flex justify-center items-center py-20">
                    <span className="w-8 h-8 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block dark:border-slate-700" />
                </div>
            ) : batches?.length === 0 ? (
                <EmptyState
                    icon={<Book4 size={32} />}
                    title="No batches yet"
                    description="You are not currently enrolled in any batches. Our team will add you to one shortly."
                />
            ) : null}

            {!error && !isLoading && (batches?.length || 0) > 0 && (
                <div className="flex flex-col sm:flex-row gap-3 mb-6">
                    <Select
                        placeholder="Subject: All"
                        data={subjectOptions}
                        value={subjectFilter}
                        onChange={setSubjectFilter}
                        clearable
                        className="w-full sm:w-[160px]"
                    />
                    <Select
                        placeholder="Grade: All"
                        data={gradeOptions}
                        value={gradeFilter}
                        onChange={setGradeFilter}
                        clearable
                        className="w-full sm:w-[160px]"
                    />
                </div>
            )}

            {!error && !isLoading && (batches?.length || 0) > 0 && filteredBatches.length === 0 && (
                <div className="flex justify-center items-center py-16">
                    <p className="text-sm text-[var(--text-muted)]">No batches match these filters.</p>
                </div>
            )}

            {!error && (
                <div className="flex flex-col gap-5">
                    {cohorts.map((cohort) => (
                        <CohortPanel
                            key={cohort.key}
                            name={cohort.name}
                            batches={cohort.batches}
                            paymentsByBatch={paymentsByBatch}
                            feeBlockByBatch={feeBlockByBatch as Map<string, string>}
                            payingId={payingId}
                            startingDm={startingDm}
                            onPay={handlePay}
                            onMessageTeacher={handleMessageTeacher}
                            onSelectTeacher={setSelectedTeacher}
                        />
                    ))}
                </div>
            )}

            {!error && !isLoading && (batches?.length || 0) > 0 && (
                <div className="mt-6 flex flex-col items-center text-center gap-2 bg-[var(--surface-card)] border border-dashed border-[var(--border)] rounded-xl p-8">
                    <OpenBook size={28} className="text-[var(--text-muted)]" />
                    <p className="text-sm font-semibold text-[var(--text-primary)]">Recorded lectures & notes</p>
                    <p className="text-xs text-[var(--text-muted)] max-w-md">
                        Module-by-module recorded lectures and downloadable notes for each subject live in{" "}
                        <button onClick={() => router.push("/courses")} className="font-semibold text-[#11224E] dark:text-slate-300 underline">
                            My classes
                        </button>.
                    </p>
                </div>
            )}

            <TeacherProfileModal
                userId={selectedTeacher?.id || ""}
                opened={!!selectedTeacher}
                onClose={() => setSelectedTeacher(null)}
                token={session?.access_token || ""}
            />

            <PaymentSuccessModal
                opened={successModalOpened}
                onClose={() => setSuccessModalOpened(false)}
                message="You can now join this batch's classes."
            />
        </div>
    );
}
