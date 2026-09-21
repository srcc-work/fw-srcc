"use client";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { IdCard, UserMultiple4, Check, ClockThree } from "@tailgrids/icons";
import { useColorScheme } from "@/theme/ColorSchemeProvider";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { StatCard } from "@/components/ui/StatCard";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { Chip, REGISTRATION_STATUS_TONE } from "@/components/ui/Chip";
import { Select } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { colors } from "@/theme/tokens";
import type { Registration } from "./components/RegistrationRow";
import { ReviewRegistrationModal } from "./components/ReviewRegistrationModal";
import { CounsellingPanel } from "./components/CounsellingPanel";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

const STATUS_FILTERS = [
    { value: "all", label: "All statuses" },
    { value: "REGISTERED", label: "Registered" },
    { value: "REG_FEE_PAID", label: "Fee paid" },
    { value: "PENDING_APPROVAL", label: "Pending approval" },
    { value: "APPROVED", label: "Approved" },
    { value: "REJECTED", label: "Rejected" },
];

export default function EnrollmentPage() {
    const { session } = useAdmin();
    const { colorScheme } = useColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const token = session?.access_token || "";
    const searchParams = useSearchParams();
    const highlightId = searchParams.get("highlight") || undefined;

    const [tab, setTab] = useState<"registrations" | "counselling">(
        searchParams.get("tab") === "counselling" ? "counselling" : "registrations",
    );
    const [statusFilter, setStatusFilter] = useState("all");
    const { data, isLoading, mutate } = useSWR(token ? ["/admin/registrations", token] : null, swrFetcher);
    const registrations: Registration[] = data?.registrations || [];
    const counts = data?.counts || {};
    const [selected, setSelected] = useState<Registration | null>(null);

    // Land straight on the flagged registration from a notification click,
    // e.g. `?tab=registrations&highlight=<id>` from a REGISTRATION_PENDING alert.
    useEffect(() => {
        if (!highlightId || tab !== "registrations" || registrations.length === 0) return;
        const match = registrations.find((r) => r.id === highlightId);
        if (match) setSelected(match);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [highlightId, registrations.length, tab]);

    const filtered = useMemo(
        () => (statusFilter === "all" ? registrations : registrations.filter((r) => r.status === statusFilter)),
        [registrations, statusFilter],
    );

    const columns: ManagementTableColumn<Registration>[] = [
        {
            key: "applicant",
            label: "Applicant",
            render: (r) => (
                <div>
                    <p className="text-sm font-semibold truncate">{r.fullName}</p>
                    <p className="text-xs truncate" style={{ color: c.textMuted }}>{r.email}</p>
                </div>
            ),
        },
        { key: "grade", label: "Grade", render: (r) => r.grade || "-" },
        { key: "cohort", label: "Cohort", render: (r) => r.cohortName || "-" },
        { key: "status", label: "Status", render: (r) => <Chip tone={REGISTRATION_STATUS_TONE[r.status] ?? "neutral"}>{r.status.replace(/_/g, " ")}</Chip> },
        { key: "createdAt", label: "Applied", render: (r) => new Date(r.createdAt).toLocaleDateString() },
        {
            key: "actions",
            label: "",
            render: (r) => (
                <div className="flex justify-end">
                    <Button size="xs" variant="outline" color="gray" onClick={() => setSelected(r)}>
                        {r.status === "PENDING_APPROVAL" ? "Review" : "View"}
                    </Button>
                </div>
            ),
        },
    ];

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1200px] w-full mx-auto space-y-6">
                <div className="flex items-center gap-2 border-b" style={{ borderColor: c.border }}>
                    {(["registrations", "counselling"] as const).map((t) => (
                        <button
                            key={t}
                            onClick={() => setTab(t)}
                            className="px-3.5 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors"
                            style={{
                                borderColor: tab === t ? colors.primary : "transparent",
                                color: tab === t ? colors.primary : c.textMuted,
                            }}
                        >
                            {t === "registrations" ? "Registrations" : "Career Counselling"}
                        </button>
                    ))}
                </div>

                {tab === "registrations" ? (
                    isLoading ? (
                        <p className="text-sm" style={{ color: c.textMuted }}>Loading registrations...</p>
                    ) : (
                        <div className="flex flex-col gap-5">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                <StatCard label="Awaiting approval" value={counts.PENDING_APPROVAL || 0} icon={<ClockThree size={20} />} delay={0.05} />
                                <StatCard label="Fee paid, picking batch" value={counts.REG_FEE_PAID || 0} icon={<UserMultiple4 size={20} />} delay={0.1} />
                                <StatCard label="Approved" value={counts.APPROVED || 0} icon={<Check size={20} />} delay={0.15} />
                                <StatCard label="Total applicants" value={registrations.length} icon={<IdCard size={20} />} delay={0.2} />
                            </div>

                            <div className="flex items-center justify-between flex-wrap gap-3">
                                <p className="font-semibold" style={{ color: c.textPrimary }}>Applicants</p>
                                <Select value={statusFilter} onChange={(v) => setStatusFilter(v || "all")} data={STATUS_FILTERS} style={{ width: 200 }} />
                            </div>

                            <ManagementTable
                                rows={filtered}
                                columns={columns}
                                getId={(r) => r.id}
                                getSearchText={(r) => `${r.fullName} ${r.email} ${r.cohortName || ""}`}
                                searchPlaceholder="Search by name, email, or cohort..."
                                emptyMessage="No registrations found."
                                highlightId={highlightId}
                            />
                        </div>
                    )
                ) : (
                    <CounsellingPanel token={token} highlightId={tab === "counselling" ? highlightId : undefined} />
                )}
            </div>

            <ReviewRegistrationModal registration={selected} token={token} onClose={() => setSelected(null)} onUpdated={mutate} />
        </div>
    );
}
