"use client";
import { UserMultiple4, User2, CheckCircle1 } from "@tailgrids/icons";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { AccountStatusBadge } from "@/components/AccountStatusBadge";
import { ModerationMenu } from "@/components/ModerationMenu";
import { StatCard } from "@/components/ui/StatCard";
import { Avatar } from "@/components/ui/Avatar";
import { PeopleTabs } from "@/components/people/PeopleTabs";
import { StudentDetailModal } from "./components/StudentDetailModal";
import { shortId } from "@/lib/shortId";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface StudentRow {
    id: string;
    fullName: string;
    email: string;
    batchCount: number;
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

    const stats = useMemo(() => {
        const unassigned = students.filter((s) => s.batchCount === 0).length;
        return { total: students.length, unassigned, assigned: students.length - unassigned };
    }, [students]);

    const columns: ManagementTableColumn<StudentRow>[] = [
        {
            key: "name",
            label: "Student",
            render: (s) => (
                <div className="flex items-center gap-2.5">
                    <Avatar name={s.fullName} avatarUrl={s.avatarUrl} />
                    <div>
                        <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold">{s.fullName}</span>
                            <span className="text-xs font-mono rounded-full px-1.5 py-0.5 border border-slate-300 text-slate-500">
                                ID {shortId(s.id)}
                            </span>
                        </div>
                        <p className="text-xs text-slate-500">{s.email}</p>
                    </div>
                </div>
            ),
        },
        { key: "batches", label: "Batches", render: (s) => s.batchCount },
        {
            key: "status",
            label: "Status",
            render: (s) => (
                <AccountStatusBadge isBanned={s.isBanned} suspendedUntil={s.suspendedUntil} />
            ),
        },
    ];

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1200px] w-full mx-auto">
                <PeopleTabs
                    tabs={[
                        { href: "/students", label: "Students", count: stats.total },
                        { href: "/teachers", label: "Teachers", count: teacherCount },
                    ]}
                />
                {isLoading ? (
                    <p className="text-sm text-slate-500">Loading students...</p>
                ) : (
                    <div className="flex flex-col gap-4">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
                        </div>
                        <ManagementTable
                            rows={students}
                            columns={columns}
                            getId={(s) => s.id}
                            getSearchText={(s) => `${s.fullName} ${s.email} ${shortId(s.id)}`}
                            searchPlaceholder="Search students by name, email, or ID..."
                            emptyMessage="No students found."
                            onRowClick={(s) => { setSelectedStudentId(s.id); setDetailEditMode(false); }}
                            renderActions={(s) => (
                                <div className="flex justify-end">
                                    <ModerationMenu
                                        userId={s.id}
                                        fullName={s.fullName}
                                        isBanned={s.isBanned}
                                        suspendedUntil={s.suspendedUntil}
                                        token={token}
                                        onDone={() => mutate()}
                                        onEdit={() => { setSelectedStudentId(s.id); setDetailEditMode(true); }}
                                    />
                                </div>
                            )}
                        />
                    </div>
                )}

                <StudentDetailModal
                    opened={!!selectedStudentId}
                    onClose={() => setSelectedStudentId(null)}
                    token={token}
                    studentId={selectedStudentId}
                    startInEditMode={detailEditMode}
                    onSaved={() => mutate()}
                />
            </div>
        </div>
    );
}
