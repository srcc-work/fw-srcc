"use client";
import { useScreen } from "@/hooks/useScreen";
import { useMemo, useState } from "react";
import { Wallet2, ClockThree, InfoTriangle, DoubleCheckMark, Plus } from "@tailgrids/icons";
import useSWR from "swr";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
import { Chip, FEE_PLAN_STATUS_TONE } from "@/components/ui/Chip";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { FilterPills } from "@/components/ui/FilterPills";
import { Button } from "@/components/ui/Button";
import { colors } from "@/theme/tokens";
import { shortId } from "@/lib/shortId";
import { CreateFeePlanModal } from "./components/CreateFeePlanModal";
import { FeePlanDetailModal, type FeePlanRow } from "./components/FeePlanDetailModal";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

export default function FeesPage() {
    const { session } = useAdmin();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const token = session?.access_token || "";
    const { data, isLoading, mutate } = useSWR(token ? ["/admin/fee-plans", token] : null, swrFetcher);

    const plans: FeePlanRow[] = data?.feePlans || [];
    const [statusFilter, setStatusFilter] = useState<string>("all");
    const [createOpened, setCreateOpened] = useScreen("new-plan", false);
    const [selected, setSelected] = useScreen<FeePlanRow | null>("plan", null, (id) => plans.find((x) => x.id === id));

    const filtered = useMemo(
        () => plans.filter((p) => statusFilter === "all" || p.status === statusFilter),
        [plans, statusFilter],
    );

    const stats = useMemo(() => {
        const active = plans.filter((p) => p.status === "ACTIVE").length;
        const blocked = plans.filter((p) => p.status === "ACTIVE" && p.installments.some((i) => i.status === "BLOCKED")).length;
        const overdue = plans.filter((p) => p.status === "ACTIVE" && p.installments.some((i) => i.status === "OVERDUE")).length;
        const collected = plans.reduce((sum, p) => sum + p.installments.filter((i) => i.status === "PAID").reduce((s, i) => s + i.amount, 0), 0);
        return { active, blocked, overdue, collected };
    }, [plans]);

    const columns: ManagementTableColumn<FeePlanRow>[] = [
        {
            key: "student",
            label: "Student",
            render: (p) => (
                <div>
                    <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold truncate">{p.student?.name}</span>
                        <span className="text-xs text-slate-400">ID {shortId(p.student?.id || "")}</span>
                    </div>
                    <p className="text-xs" style={{ color: c.textMuted }}>{p.student?.email}</p>
                </div>
            ),
        },
        {
            key: "batch",
            label: "Batch",
            render: (p) => <span className="text-sm">{p.batch?.name}</span>,
        },
        {
            key: "amount",
            label: "Total",
            render: (p) => <span className="font-semibold">₹{p.totalAmount.toLocaleString("en-IN")}</span>,
        },
        {
            key: "planType",
            label: "Plan",
            render: (p) => <span className="text-sm">{p.planType ?? "Not chosen"}{p.planType === "EMI" ? ` (${p.installmentCount})` : ""}</span>,
        },
        {
            key: "progress",
            label: "Installments",
            render: (p) => {
                const paid = p.installments.filter((i) => i.status === "PAID").length;
                const blocked = p.installments.some((i) => i.status === "BLOCKED");
                return (
                    <span className="text-sm" style={{ color: blocked ? "#DC2626" : c.textMuted }}>
                        {p.installments.length === 0 ? "-" : `${paid}/${p.installments.length} paid${blocked ? " · blocked" : ""}`}
                    </span>
                );
            },
        },
        {
            key: "status",
            label: "Status",
            render: (p) => <Chip tone={FEE_PLAN_STATUS_TONE[p.status] ?? "neutral"}>{p.status}</Chip>,
        },
        {
            key: "actions",
            label: "",
            render: (p) => (
                <div className="flex justify-end">
                    <Button size="xs" variant="outline" color="gray" onClick={() => setSelected(p)}>View</Button>
                </div>
            ),
        },
    ];

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1280px] w-full mx-auto space-y-6">
                {isLoading ? (
                    <p className="text-sm" style={{ color: c.textMuted }}>Loading fee plans...</p>
                ) : (
                    <div className="flex flex-col gap-5">
                        <StatStrip>
                            <StatCard label="Active Plans" value={stats.active} hint="Currently enforced" icon={<Wallet2 size={20} />} />
                            <StatCard label="Collected" value={`₹${stats.collected.toLocaleString("en-IN")}`} hint="Across all installments" icon={<DoubleCheckMark size={20} />} />
                            <StatCard label="Overdue" value={stats.overdue} hint="In grace period" icon={<ClockThree size={20} />} />
                            <StatCard label="Blocked" value={stats.blocked} hint="Access paused" icon={<InfoTriangle size={20} />} />
                        </StatStrip>

                        <ManagementTable
                            rows={filtered}
                            columns={columns}
                            getId={(p) => p.id}
                            getSearchText={(p) => `${p.student?.name} ${p.student?.email} ${p.batch?.name}`}
                            searchPlaceholder="Search by student or batch..."
                            emptyMessage="No fee plans found."
                            toolbar={
                                <>
                                    <FilterPills
                                        value={statusFilter}
                                        onChange={setStatusFilter}
                                        options={[
                                            { value: "all", label: "All", count: plans.length },
                                            { value: "ACTIVE", label: "Active", count: plans.filter((p) => p.status === "ACTIVE").length },
                                            { value: "COMPLETED", label: "Completed", count: plans.filter((p) => p.status === "COMPLETED").length },
                                            { value: "CANCELLED", label: "Cancelled", count: plans.filter((p) => p.status === "CANCELLED").length },
                                        ]}
                                    />
                                    <Button size="xs" color="primary" leftSection={<Plus size={14} />} onClick={() => setCreateOpened(true)}>
                                        Create fee plan
                                    </Button>
                                </>
                            }
                        />
                    </div>
                )}
            </div>

            {token && (
                <CreateFeePlanModal
                    opened={createOpened}
                    onClose={() => setCreateOpened(false)}
                    token={token}
                    onCreated={() => mutate()}
                />
            )}

            {selected && token && (
                <FeePlanDetailModal
                    opened={!!selected}
                    onClose={() => setSelected(null)}
                    token={token}
                    plan={selected}
                    onUpdated={() => mutate()}
                />
            )}
        </div>
    );
}
