"use client";
import { useScreen } from "@/hooks/useScreen";
import { UserMultiple4, User2, CheckCircle1, UserMultiple1 } from "@tailgrids/icons";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { usePortalAction, usePortalData } from "@/hooks/usePortalApi";
import useSWR from "swr";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { DirectoryWorkspace } from "@/components/people/DirectoryWorkspace";
import { ModerationMenu } from "@/components/ModerationMenu";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { StudentDetailModal } from "./components/StudentDetailModal";
import { CreateStudentModal } from "./components/CreateStudentModal";
import { shortId } from "@/lib/shortId";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface StudentRow {
    id: string;
    fullName: string;
    email: string;
    batchCount: number;
    state?: string | null;
    isBanned: boolean;
    suspendedUntil: string | null;
    avatarUrl: string | null;
}

function Students() {
    const { run } = usePortalAction();
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const { data, isLoading, mutate } = useSWR(
        token ? ["/admin/students-directory", token] : null,
        swrFetcher,
    );

    const students: StudentRow[] = data?.students || [];
    const [selectedStudentId, setSelectedStudentId] = useScreen<string | null>("student", null, (id) => id);
    const [detailEditMode, setDetailEditMode] = useState(false);
    const params = useSearchParams();
    const router = useRouter();
    const leadId = params.get("lead");
    const { data: found } = usePortalData<{ leads: { fullName: string; email: string | null; phone: string | null }[] }>(leadId ? `/admin/leads?id=${leadId}&size=1` : null);
    const lead = found?.leads[0];
    const [createOpen, setCreateOpen] = useScreen("new-student", false);

    const stats = useMemo(() => {
        const unassigned = students.filter((s) => s.batchCount === 0).length;
        return { total: students.length, unassigned, assigned: students.length - unassigned };
    }, [students]);

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1280px] w-full mx-auto">
                <div className="mb-5 flex justify-end">
                    <Button color="primary" leftSection={<UserMultiple1 size={16} />} onClick={() => setCreateOpen(true)}>
                        Admit a student
                    </Button>
                </div>
                <CreateStudentModal
                    opened={createOpen && (!leadId || !!found)}
                    onClose={() => { setCreateOpen(false); if (leadId) router.replace("/students"); }}
                    token={token}
                    initial={lead ? { fullName: lead.fullName, email: lead.email ?? "", phone: lead.phone ?? "" } : undefined}
                    onCreated={() => {
                        mutate();
                        if (leadId) run("PATCH", `/admin/leads/${leadId}/stage`, { stage: "JOINED" }, "The enquiry is marked as joined.");
                    }}
                />
                {isLoading ? (
                    <p className="text-sm text-slate-500">Loading students...</p>
                ) : (
                    <div className="flex flex-col gap-4">
                        <StatStrip>
                            <StatCard
                                label="Total Students"
                                value={stats.total}
                                hint="Enrolled on platform"
                                icon={<UserMultiple4 size={20} />}
                            />
                            <StatCard
                                label="In a Batch"
                                value={stats.assigned}
                                hint="Assigned to at least one batch"
                                icon={<CheckCircle1 size={20} />}
                            />
                            <StatCard
                                label="Unassigned"
                                value={stats.unassigned}
                                hint="Not yet in a batch"
                                icon={<User2 size={20} />}
                            />
                        </StatStrip>
                        <DirectoryWorkspace
                            rows={students}
                            getId={(s) => s.id}
                            getSearchText={(s) => `${s.fullName} ${s.email} ${s.state || ""} ${shortId(s.id)}`}
                            searchPlaceholder="Search name, email, state or ID"
                            emptyMessage="No students found."
                            selectedId={selectedStudentId}
                            onSelect={(id) => { setSelectedStudentId(id); setDetailEditMode(false); }}
                            idleTitle="Select a student"
                            idleHint="Profile, batches and payments open here, beside the roster."
                            renderRow={(s) => {
                                const active = s.id === selectedStudentId;
                                return (
                                    <div className="flex items-center gap-3">
                                        <Avatar name={s.fullName} avatarUrl={s.avatarUrl} />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-semibold">{s.fullName}</p>
                                            <p className={`truncate text-xs ${active ? "text-white/70" : "text-slate-500"}`}>{s.email}</p>
                                        </div>
                                        <span className={`shrink-0 text-xs tabular-nums ${active ? "text-white/80" : "text-slate-500"}`}>
                                            {s.batchCount} {s.batchCount === 1 ? "batch" : "batches"}
                                        </span>
                                    </div>
                                );
                            }}
                            detailToolbar={(s) => (
                                <ModerationMenu
                                    userId={s.id}
                                    fullName={s.fullName}
                                    isBanned={s.isBanned}
                                    suspendedUntil={s.suspendedUntil}
                                    token={token}
                                    onDone={() => mutate()}
                                    onEdit={() => setDetailEditMode(true)}
                                />
                            )}
                            detail={
                                <StudentDetailModal
                                    embedded
                                    opened={!!selectedStudentId}
                                    onClose={() => setSelectedStudentId(null)}
                                    token={token}
                                    studentId={selectedStudentId}
                                    startInEditMode={detailEditMode}
                                    onSaved={() => mutate()}
                                />
                            }
                        />
                    </div>
                )}

            </div>
        </div>
    );
}

export default function StudentsPage() { return <Suspense><Students /></Suspense>; }
