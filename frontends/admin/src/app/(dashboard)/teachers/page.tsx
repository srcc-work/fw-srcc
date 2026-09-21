"use client";
import { useState } from "react";
import { Hat1, BarChart2, Shield1Check } from "@tailgrids/icons";
import { useMemo } from "react";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import useSWR from "swr";
import { TeacherDetailModal } from "./components/TeacherDetailModal";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { AccountStatusBadge } from "@/components/AccountStatusBadge";
import { ModerationMenu } from "@/components/ModerationMenu";
import { StatCard } from "@/components/ui/StatCard";
import { Avatar } from "@/components/ui/Avatar";
import { PeopleTabs } from "@/components/people/PeopleTabs";
import { shortId } from "@/lib/shortId";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface TeacherRow {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    location: string | null;
    qualification: string | null;
    verified: boolean;
    existingBatches: { id: string }[];
    isBanned: boolean;
    suspendedUntil: string | null;
    avatarUrl: string | null;
}

function DirectoryTab({ token, teachers, isLoading, mutate }: {
    token: string;
    teachers: TeacherRow[];
    isLoading: boolean;
    mutate: () => void;
}) {
    const [selectedTeacherId, setSelectedTeacherId] = useState<string | null>(null);
    const [detailEditMode, setDetailEditMode] = useState(false);

    const columns: ManagementTableColumn<TeacherRow>[] = [
        {
            key: "name",
            label: "Teacher",
            render: (t) => (
                <div className="flex items-center gap-2.5">
                    <Avatar name={t.fullName} avatarUrl={t.avatarUrl} />
                    <div>
                        <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold">{t.fullName}</span>
                            {t.verified && (
                                <Shield1Check size={13} style={{ color: "#059669" }} />
                            )}
                            <span className="text-xs font-mono rounded-full px-1.5 py-0.5 border border-slate-300 text-slate-500">
                                ID {shortId(t.id)}
                            </span>
                        </div>
                        <p className="text-xs text-slate-500">{t.email}</p>
                    </div>
                </div>
            ),
        },
        { key: "qualification", label: "Qualification", render: (t) => t.qualification || "-" },
        { key: "phone", label: "Phone", render: (t) => t.phone || "-" },
        { key: "location", label: "Location", render: (t) => t.location || "-" },
        { key: "batches", label: "Active Batches", render: (t) => t.existingBatches?.length || 0 },
        {
            key: "status",
            label: "Status",
            render: (t) => (
                <AccountStatusBadge isBanned={t.isBanned} suspendedUntil={t.suspendedUntil} />
            ),
        },
    ];

    if (isLoading) {
        return (
            <div className="flex items-center justify-center" style={{ minHeight: 300 }}>
                <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin" />
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-4">
            <ManagementTable
                rows={teachers}
                columns={columns}
                getId={(t) => t.id}
                getSearchText={(t) => `${t.fullName} ${t.email} ${t.location || ""} ${shortId(t.id)}`}
                searchPlaceholder="Search teachers by name, email, location, or ID..."
                emptyMessage="No teachers found."
                onRowClick={(t) => { setSelectedTeacherId(t.id); setDetailEditMode(false); }}
                renderActions={(t) => (
                    <div className="flex justify-end">
                        <ModerationMenu
                            userId={t.id}
                            fullName={t.fullName}
                            isBanned={t.isBanned}
                            suspendedUntil={t.suspendedUntil}
                            token={token}
                            onDone={() => mutate()}
                            onEdit={() => { setSelectedTeacherId(t.id); setDetailEditMode(true); }}
                        />
                    </div>
                )}
            />

            <TeacherDetailModal
                opened={!!selectedTeacherId}
                onClose={() => setSelectedTeacherId(null)}
                token={token}
                teacherId={selectedTeacherId}
                startInEditMode={detailEditMode}
                onSaved={() => mutate()}
            />
        </div>
    );
}

export default function Page() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const { data: directoryData, isLoading, mutate } = useSWR(token ? ["/admin/teachers-directory", token] : null, swrFetcher);
    const { data: studentData } = useSWR(token ? ["/admin/students-directory", token] : null, swrFetcher);

    const teachers: TeacherRow[] = directoryData?.teachers || [];
    const studentCount: number = studentData?.students?.length ?? 0;

    const headerStats = useMemo(() => {
        const totalBatches = teachers.reduce((s, t) => s + (t.existingBatches?.length || 0), 0);
        const activeTeachers = teachers.filter((t) => (t.existingBatches?.length || 0) > 0).length;
        const verified = teachers.filter((t) => t.verified).length;
        return {
            total: teachers.length,
            activeTeachers,
            verified,
            avgBatches: teachers.length > 0 ? Math.round((totalBatches / teachers.length) * 10) / 10 : 0,
        };
    }, [teachers]);

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1200px] w-full mx-auto">
                <PeopleTabs
                    tabs={[
                        { href: "/students", label: "Students", count: studentCount },
                        { href: "/teachers", label: "Teachers", count: teachers.length },
                    ]}
                />
                {teachers.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-6">
                        <StatCard label="Total Teachers" value={headerStats.total} hint="On platform" icon={<Hat1 size={20} />} delay={0.05} />
                        <StatCard label="Active Teachers" value={headerStats.activeTeachers} hint="With assigned batches" icon={<BarChart2 size={20} />} delay={0.1} />
                        <StatCard label="Verified" value={headerStats.verified} hint="Credentials verified" icon={<Shield1Check size={20} />} delay={0.15} />
                        <StatCard label="Avg Batches" value={headerStats.avgBatches} hint="Per teacher" icon={<BarChart2 size={20} />} delay={0.2} />
                    </div>
                )}
                <DirectoryTab token={token} teachers={teachers} isLoading={isLoading} mutate={mutate} />
            </div>
        </div>
    );
}
