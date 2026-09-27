"use client";
import { useState } from "react";
import { Hat1, BarChart2, Shield1Check } from "@tailgrids/icons";
import { useMemo } from "react";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import useSWR from "swr";
import { TeacherDetailModal } from "./components/TeacherDetailModal";
import { DirectoryWorkspace } from "@/components/people/DirectoryWorkspace";
import { ModerationMenu } from "@/components/ModerationMenu";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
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
    state?: string | null;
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

    if (isLoading) {
        return (
            <div className="flex items-center justify-center" style={{ minHeight: 300 }}>
                <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin" />
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-4">
            <DirectoryWorkspace
                rows={teachers}
                getId={(t) => t.id}
                getSearchText={(t) => `${t.fullName} ${t.email} ${t.location || ""} ${t.state || ""} ${t.qualification || ""} ${shortId(t.id)}`}
                searchPlaceholder="Search name, email, location, state or ID"
                emptyMessage="No teachers found."
                selectedId={selectedTeacherId}
                onSelect={(id) => { setSelectedTeacherId(id); setDetailEditMode(false); }}
                idleTitle="Select a teacher"
                idleHint="Profile, subjects and assigned batches open here, beside the roster."
                renderRow={(t) => {
                    const active = t.id === selectedTeacherId;
                    const batches = t.existingBatches?.length || 0;
                    return (
                        <div className="flex items-center gap-3">
                            <Avatar name={t.fullName} avatarUrl={t.avatarUrl} />
                            <div className="min-w-0 flex-1">
                                <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
                                    <span className="truncate">{t.fullName}</span>
                                    {t.verified && <Shield1Check size={13} className={active ? "shrink-0 text-white" : "shrink-0 text-emerald-600"} />}
                                </p>
                                <p className={`truncate text-xs ${active ? "text-white/70" : "text-slate-500"}`}>
                                    {t.qualification || t.email}
                                </p>
                            </div>
                            <span className={`shrink-0 text-xs tabular-nums ${active ? "text-white/80" : "text-slate-500"}`}>
                                {batches} {batches === 1 ? "batch" : "batches"}
                            </span>
                        </div>
                    );
                }}
                detailToolbar={(t) => (
                    <ModerationMenu
                        userId={t.id}
                        fullName={t.fullName}
                        isBanned={t.isBanned}
                        suspendedUntil={t.suspendedUntil}
                        token={token}
                        onDone={() => mutate()}
                        onEdit={() => setDetailEditMode(true)}
                    />
                )}
                detail={
                    <TeacherDetailModal
                        embedded
                        opened={!!selectedTeacherId}
                        onClose={() => setSelectedTeacherId(null)}
                        token={token}
                        teacherId={selectedTeacherId}
                        startInEditMode={detailEditMode}
                        onSaved={() => mutate()}
                    />
                }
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
                    <StatStrip className="mb-6">
                        <StatCard label="Total Teachers" value={headerStats.total} hint="On platform" icon={<Hat1 size={20} />} delay={0.05} />
                        <StatCard label="Active Teachers" value={headerStats.activeTeachers} hint="With assigned batches" icon={<BarChart2 size={20} />} delay={0.1} />
                        <StatCard label="Verified" value={headerStats.verified} hint="Credentials verified" icon={<Shield1Check size={20} />} delay={0.15} />
                        <StatCard label="Avg Batches" value={headerStats.avgBatches} hint="Per teacher" icon={<BarChart2 size={20} />} delay={0.2} />
                    </StatStrip>
                )}
                <DirectoryTab token={token} teachers={teachers} isLoading={isLoading} mutate={mutate} />
            </div>
        </div>
    );
}
