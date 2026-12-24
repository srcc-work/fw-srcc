"use client";
import { useScreen } from "@/hooks/useScreen";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { UserMultiple1, Check, Close, FileText, User2, Plus } from "@tailgrids/icons";
import { CreateTeacherApplicationModal } from "./components/CreateTeacherApplicationModal";
import { useColorScheme } from "@/theme/ColorSchemeProvider";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
import { Chip, type ChipTone } from "@/components/ui/Chip";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { FilterPills } from "@/components/ui/FilterPills";
import { Textarea, Select } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { colors } from "@/theme/tokens";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

const STATUS_TONE: Record<string, ChipTone> = {
    PENDING: "info",
    SHORTLISTED: "warning",
    APPROVED: "success",
    REJECTED: "danger",
};

interface Application {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    qualification: string;
    yearsExperience: number | null;
    subjects: string[];
    preferredMode: string | null;
    availability: string | null;
    resumeUrl: string | null;
    status: "PENDING" | "SHORTLISTED" | "REJECTED" | "APPROVED";
    reviewNote: string | null;
    reviewedAt: string | null;
    createdUserId: string | null;
    createdAt: string;
}

function DossierModal({ application, token, onClose, onUpdated }: { application: Application | null; token: string; onClose: () => void; onUpdated: () => void }) {
    const notifications = useNotifications();
    const [reviewNote, setReviewNote] = useState(application?.reviewNote || "");
    const [busy, setBusy] = useState<string | null>(null);

    if (!application) return null;

    const handleTransition = async (status: "SHORTLISTED" | "REJECTED" | "APPROVED") => {
        setBusy(status);
        try {
            const res = await apiFetch(`/admin/teacher-applications/${application.id}`, token, {
                method: "PATCH",
                body: JSON.stringify({ status, reviewNote: reviewNote.trim() || null }),
            });
            if (!res.success) throw new Error(res.error || "Failed to update application");
            notifications.show({
                title: status === "APPROVED" ? "Account created" : "Updated",
                message: status === "APPROVED"
                    ? `${application.fullName} was invited to set up their teacher account.`
                    : `Application marked ${status.toLowerCase()}.`,
                color: status === "REJECTED" ? "red" : "teal",
            });
            onUpdated();
            onClose();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setBusy(null);
        }
    };

    return (
        <Modal opened={!!application} onClose={onClose} title={application.fullName} size="lg" placement="drawer">
            <div className="flex flex-col gap-4">
                <div className="flex items-center gap-2 flex-wrap">
                    <Chip tone={STATUS_TONE[application.status]}>{application.status}</Chip>
                    <span className="text-xs text-slate-500">
                        Applied {new Date(application.createdAt).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" })}
                    </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                        <p className="text-xs text-slate-500">Email</p>
                        <p className="font-medium">{application.email}</p>
                    </div>
                    <div>
                        <p className="text-xs text-slate-500">Phone</p>
                        <p className="font-medium">{application.phone || "-"}</p>
                    </div>
                    <div>
                        <p className="text-xs text-slate-500">Qualification</p>
                        <p className="font-medium">{application.qualification}</p>
                    </div>
                    <div>
                        <p className="text-xs text-slate-500">Experience</p>
                        <p className="font-medium">{application.yearsExperience != null ? `${application.yearsExperience} years` : "-"}</p>
                    </div>
                    <div>
                        <p className="text-xs text-slate-500">Preferred mode</p>
                        <p className="font-medium">{application.preferredMode || "-"}</p>
                    </div>
                    <div>
                        <p className="text-xs text-slate-500">Availability</p>
                        <p className="font-medium">{application.availability || "-"}</p>
                    </div>
                </div>

                {application.subjects.length > 0 && (
                    <div>
                        <p className="text-xs text-slate-500 mb-1">Subjects</p>
                        <div className="flex flex-wrap gap-1.5">
                            {application.subjects.map((s) => <Chip key={s} tone="neutral">{s}</Chip>)}
                        </div>
                    </div>
                )}

                {application.resumeUrl && (
                    <a href={application.resumeUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: colors.primary }}>
                        <FileText size={16} /> View resume
                    </a>
                )}

                <Textarea
                    label="Review note (optional)"
                    placeholder="Internal note about this decision..."
                    minRows={3}
                    value={reviewNote}
                    onChange={setReviewNote}
                />

                {application.status === "APPROVED" ? (
                    <div className="flex items-center gap-2 rounded-lg p-3 bg-emerald-600 text-white text-sm">
                        <User2 size={16} /> Account created - invite email sent.
                    </div>
                ) : (
                    <div className="flex items-center justify-end gap-2 flex-wrap">
                        {application.status !== "REJECTED" && (
                            <Button variant="outline" color={colors.danger} loading={busy === "REJECTED"} leftSection={<Close size={15} />} onClick={() => handleTransition("REJECTED")}>
                                Reject
                            </Button>
                        )}
                        {application.status === "PENDING" && (
                            <Button variant="outline" color={colors.secondary} loading={busy === "SHORTLISTED"} onClick={() => handleTransition("SHORTLISTED")}>
                                Shortlist
                            </Button>
                        )}
                        <Button color="primary" loading={busy === "APPROVED"} leftSection={<Check size={15} />} onClick={() => handleTransition("APPROVED")}>
                            Approve & Create Account
                        </Button>
                    </div>
                )}
            </div>
        </Modal>
    );
}

export default function CareerApplicationsPage() {
    const { session } = useAdmin();
    const { colorScheme } = useColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const token = session?.access_token || "";
    const searchParams = useSearchParams();
    const highlightId = searchParams.get("highlight") || undefined;

    const { data, isLoading, mutate } = useSWR(token ? ["/admin/teacher-applications", token] : null, swrFetcher);
    const applications: Application[] = data?.applications || [];
    const [statusFilter, setStatusFilter] = useState<string>("all");
    const [selected, setSelected] = useScreen<Application | null>("applicant", null, (id) => applications.find((x) => x.id === id));
    const [createOpen, setCreateOpen] = useScreen("new-applicant", false);

    // Auto-open the flagged application from a NEW_TEACHER_APPLICATION notification.
    useEffect(() => {
        if (!highlightId || applications.length === 0) return;
        const match = applications.find((a) => a.id === highlightId);
        if (match) setSelected(match);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [highlightId, applications.length]);

    const filtered = useMemo(
        () => (statusFilter === "all" ? applications : applications.filter((a) => a.status === statusFilter)),
        [applications, statusFilter],
    );

    const stats = useMemo(() => ({
        total: applications.length,
        pending: applications.filter((a) => a.status === "PENDING").length,
        shortlisted: applications.filter((a) => a.status === "SHORTLISTED").length,
        approved: applications.filter((a) => a.status === "APPROVED").length,
    }), [applications]);

    const columns: ManagementTableColumn<Application>[] = [
        {
            key: "name",
            label: "Candidate",
            render: (a) => (
                <div>
                    <p className="text-sm font-semibold truncate">{a.fullName}</p>
                    <p className="text-xs" style={{ color: c.textMuted }}>{a.email}</p>
                </div>
            ),
        },
        {
            key: "qualification",
            label: "Qualification",
            render: (a) => (
                <div>
                    <p className="text-sm">{a.qualification}</p>
                    <p className="text-xs" style={{ color: c.textMuted }}>{a.yearsExperience != null ? `${a.yearsExperience} yrs exp` : ""}</p>
                </div>
            ),
        },
        {
            key: "subjects",
            label: "Subjects",
            render: (a) => (
                <div className="flex flex-wrap gap-1">
                    {a.subjects.slice(0, 3).map((s) => <Chip key={s} tone="neutral">{s}</Chip>)}
                </div>
            ),
        },
        {
            key: "status",
            label: "Status",
            render: (a) => <Chip tone={STATUS_TONE[a.status]}>{a.status}</Chip>,
        },
        {
            key: "createdAt",
            label: "Applied",
            render: (a) => new Date(a.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
        },
        {
            key: "actions",
            label: "",
            render: (a) => (
                <div className="flex justify-end">
                    <Button size="xs" variant="outline" color="gray" onClick={() => setSelected(a)}>Review</Button>
                </div>
            ),
        },
    ];

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1280px] w-full mx-auto space-y-6">
                {isLoading ? (
                    <p className="text-sm" style={{ color: c.textMuted }}>Loading applications...</p>
                ) : (
                    <div className="flex flex-col gap-5">
                        <StatStrip>
                            <StatCard label="Total Applications" value={stats.total} icon={<UserMultiple1 size={20} />} />
                            <StatCard label="Pending Review" value={stats.pending} icon={<FileText size={20} />} />
                            <StatCard label="Shortlisted" value={stats.shortlisted} icon={<User2 size={20} />} />
                            <StatCard label="Approved" value={stats.approved} icon={<Check size={20} />} />
                        </StatStrip>

                        <ManagementTable
                            rows={filtered}
                            columns={columns}
                            getId={(a) => a.id}
                            getSearchText={(a) => `${a.fullName} ${a.email} ${a.qualification}`}
                            searchPlaceholder="Search by name, email, or qualification..."
                            emptyMessage="No applications found."
                            highlightId={highlightId}
                            toolbar={
                                <div className="flex items-center gap-3 flex-wrap">
                                    <FilterPills
                                        value={statusFilter}
                                        onChange={setStatusFilter}
                                        options={[
                                            { value: "all", label: "All", count: applications.length },
                                            { value: "PENDING", label: "Pending", count: stats.pending },
                                            { value: "SHORTLISTED", label: "Shortlisted", count: stats.shortlisted },
                                            { value: "APPROVED", label: "Approved", count: stats.approved },
                                            { value: "REJECTED", label: "Rejected", count: applications.filter((x) => x.status === "REJECTED").length },
                                        ]}
                                    />
                                    <Button color="primary" leftSection={<Plus size={15} />} onClick={() => setCreateOpen(true)}>Create Application</Button>
                                </div>
                            }
                        />
                    </div>
                )}
            </div>

            <DossierModal application={selected} token={token} onClose={() => setSelected(null)} onUpdated={mutate} />
            <CreateTeacherApplicationModal opened={createOpen} onClose={() => setCreateOpen(false)} token={token} onCreated={mutate} />
        </div>
    );
}
