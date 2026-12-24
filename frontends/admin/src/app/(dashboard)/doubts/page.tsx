"use client";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { FileImage } from "@tailgrids/icons";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { FilterPills } from "@/components/ui/FilterPills";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { Chip, DOUBT_STATUS_TONE, type ChipTone } from "@/components/ui/Chip";
import { colors } from "@/theme/tokens";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface DoubtRow {
    id: string;
    batchId: string;
    subject: string;
    question: string;
    description: string | null;
    attachmentUrl: string | null;
    status: "NEW" | "IN_PROGRESS" | "ANSWERED" | "RESOLVED";
    answer: string | null;
    answerAttachmentUrl: string | null;
    answeredAt: string | null;
    resolvedAt: string | null;
    createdAt: string;
    studentName: string;
    teacherName: string | null;
    batchName: string;
}

const STATUS_FILTERS = [
    { value: "all", label: "All statuses" },
    { value: "NEW", label: "New" },
    { value: "IN_PROGRESS", label: "In progress" },
    { value: "ANSWERED", label: "Answered" },
    { value: "RESOLVED", label: "Resolved" },
];

export default function DoubtsPage() {
    const { session } = useAdmin();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const token = session?.access_token || "";
    const searchParams = useSearchParams();
    const highlightId = searchParams.get("highlight") || undefined;

    const { data, isLoading } = useSWR(
        token ? ["/admin/doubts", token] : null,
        swrFetcher,
    );
    const doubts: DoubtRow[] = data?.doubts || [];
    const counts: Record<string, number> = data?.counts || { NEW: 0, IN_PROGRESS: 0, ANSWERED: 0, RESOLVED: 0 };
    const [statusFilter, setStatusFilter] = useState("all");

    // A deep-linked doubt may not be in the "all"-excluding default filter
    // (it never is, since "all" includes everything) - but reset defensively
    // in case a future default filter narrows it, same pattern as
    // enrollment/payroll/career-applications' own highlight handling.
    useEffect(() => {
        if (!highlightId || doubts.length === 0) return;
        const match = doubts.find((d) => d.id === highlightId);
        if (match) setStatusFilter("all");
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [highlightId, doubts.length]);

    const filtered = useMemo(
        () => (statusFilter === "all" ? doubts : doubts.filter((d) => d.status === statusFilter)),
        [doubts, statusFilter],
    );

    const columns: ManagementTableColumn<DoubtRow>[] = [
        {
            key: "question",
            label: "Question",
            render: (d) => (
                <div className="max-w-[320px]">
                    <p className="text-sm font-medium line-clamp-2">{d.question}</p>
                    <p className="text-xs mt-0.5" style={{ color: c.textMuted }}>{d.subject} · {d.batchName}</p>
                </div>
            ),
        },
        {
            key: "student",
            label: "Student",
            render: (d) => <span className="text-sm">{d.studentName}</span>,
        },
        {
            key: "teacher",
            label: "Teacher",
            render: (d) => <span className="text-sm">{d.teacherName || "-"}</span>,
        },
        {
            key: "attachment",
            label: "",
            render: (d) =>
                d.attachmentUrl ? (
                    <a href={d.attachmentUrl} target="_blank" rel="noopener noreferrer" style={{ color: colors.primary }}>
                        <FileImage size={16} />
                    </a>
                ) : null,
        },
        {
            key: "status",
            label: "Status",
            render: (d) => <Chip tone={(DOUBT_STATUS_TONE[d.status] ?? "neutral") as ChipTone}>{d.status.replace("_", " ")}</Chip>,
        },
        { key: "createdAt", label: "Asked", render: (d) => new Date(d.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) },
    ];

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1280px] w-full mx-auto space-y-6">
                <p className="text-sm" style={{ color: c.textMuted }}>
                    Read-only overview across every batch&apos;s doubt queue - answering a doubt stays the assigned teacher&apos;s responsibility.
                </p>

                <ManagementTable
                    rows={filtered}
                    columns={columns}
                    getId={(d) => d.id}
                    getSearchText={(d) => `${d.question} ${d.studentName} ${d.teacherName || ""} ${d.subject} ${d.batchName}`}
                    searchPlaceholder="Search by question, student, or batch..."
                    emptyMessage="No doubts found."
                    isLoading={isLoading}
                    highlightId={highlightId}
                    toolbar={
                        <FilterPills
                            value={statusFilter}
                            onChange={setStatusFilter}
                            options={STATUS_FILTERS.map((o) => ({
                                value: o.value,
                                label: o.value === "all" ? "All" : o.label,
                                count: o.value === "all" ? Object.values(counts).reduce((x, y) => x + y, 0) : counts[o.value] || 0,
                            }))}
                        />
                    }
                />

            </div>
        </div>
    );
}
