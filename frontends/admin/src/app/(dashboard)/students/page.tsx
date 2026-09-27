"use client";
import { UserMultiple4, User2, CheckCircle1, UserMultiple1 } from "@tailgrids/icons";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { DirectoryWorkspace } from "@/components/people/DirectoryWorkspace";
import { ModerationMenu } from "@/components/ModerationMenu";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { PeopleTabs } from "@/components/people/PeopleTabs";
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

export default function Page() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const { data, isLoading, mutate } = useSWR(
        token ? ["/admin/students-directory", token] : null,
        swrFetcher,
    );
    const { data: teacherData } = useSWR(token ? ["/admin/teachers-directory", token] : null, swrFetcher);

    const students: StudentRow[] = data?.students || [];
    const teacherCount: number = teacherData?.teachers?.length ?? 0;
    const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
    const [detailEditMode, setDetailEditMode] = useState(false);
    const [createOpen, setCreateOpen] = useState(false);

    const stats = useMemo(() => {
        const unassigned = students.filter((s) => s.batchCount === 0).length;
        return { total: students.length, unassigned, assigned: students.length - unassigned };
    }, [students]);

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1200px] w-full mx-auto">
                <div className="flex items-center justify-between gap-3">
                    <PeopleTabs
                        tabs={[
                            { href: "/students", label: "Students", count: stats.total },
                            { href: "/teachers", label: "Teachers", count: teacherCount },
                        ]}
                    />
                    <Button color="primary" leftSection={<UserMultiple1 size={16} />} onClick={() => setCreateOpen(true)}>
                        Create Student
                    </Button>
                </div>
                <CreateStudentModal
                    opened={createOpen}
                    onClose={() => setCreateOpen(false)}
                    token={token}
                    onCreated={() => mutate()}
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
                                delay={0.05}
                            />
                            <StatCard
                                label="In a Batch"
                                value={stats.assigned}
                                hint="Assigned to at least one batch"
                                icon={<CheckCircle1 size={20} />}
                                delay={0.1}
                            />
                            <StatCard
                                label="Unassigned"
                                value={stats.unassigned}
                                hint="Not yet in a batch"
                                icon={<User2 size={20} />}
                                delay={0.15}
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
