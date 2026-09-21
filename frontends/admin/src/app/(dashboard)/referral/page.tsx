"use client";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { Share1, UserMultiple1, CheckCircle1 } from "@tailgrids/icons";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { StatCard } from "@/components/ui/StatCard";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { Chip, REFERRAL_STATUS_TONE, type ChipTone } from "@/components/ui/Chip";
import { Select } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { colors } from "@/theme/tokens";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface ReferralRow {
    id: string;
    referrerId: string;
    referrerName: string;
    referredName: string;
    referredEmail: string;
    referredPhone: string | null;
    status: "PENDING" | "ENROLLED" | "EXPIRED";
    createdAt: string;
    enrolledAt: string | null;
}

interface LeaderboardRow {
    referrerId: string;
    referrerName: string;
    total: number;
    enrolled: number;
}

const STATUS_OPTIONS: { value: string; label: string }[] = [
    { value: "PENDING", label: "Pending" },
    { value: "ENROLLED", label: "Enrolled" },
    { value: "EXPIRED", label: "Expired" },
];

export default function ReferralPage() {
    const { session } = useAdmin();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const notifications = useNotifications();
    const token = session?.access_token || "";

    const { data, isLoading, mutate } = useSWR(
        token ? ["/admin/referrals", token] : null,
        swrFetcher,
    );
    const referrals: ReferralRow[] = data?.referrals || [];
    const leaderboard: LeaderboardRow[] = data?.leaderboard || [];
    const [updatingId, setUpdatingId] = useState<string | null>(null);

    const stats = useMemo(() => {
        const enrolled = referrals.filter((r) => r.status === "ENROLLED").length;
        const pending = referrals.filter((r) => r.status === "PENDING").length;
        const rate = referrals.length > 0 ? (enrolled / referrals.length) * 100 : 0;
        return { total: referrals.length, enrolled, pending, rate };
    }, [referrals]);

    const updateStatus = async (id: string, status: string) => {
        setUpdatingId(id);
        try {
            const res = await apiFetch(`/admin/referrals/${id}`, token, {
                method: "PATCH",
                body: JSON.stringify({ status }),
            });
            if (!res.success) throw new Error(res.error || "Failed to update status");
            notifications.show({ color: "teal", message: "Referral status updated." });
            mutate();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to update status." });
        } finally {
            setUpdatingId(null);
        }
    };

    const columns: ManagementTableColumn<ReferralRow>[] = [
        {
            key: "referrer",
            label: "Referred by",
            render: (r) => <span className="text-sm font-semibold">{r.referrerName}</span>,
        },
        {
            key: "referred",
            label: "Prospective student",
            render: (r) => (
                <div>
                    <p className="text-sm">{r.referredName}</p>
                    <p className="text-xs" style={{ color: c.textMuted }}>{r.referredEmail}{r.referredPhone ? ` · ${r.referredPhone}` : ""}</p>
                </div>
            ),
        },
        { key: "createdAt", label: "Referred on", render: (r) => new Date(r.createdAt).toLocaleDateString() },
        {
            key: "status",
            label: "Status",
            render: (r) => (
                <div className="flex items-center gap-2">
                    <Chip tone={(REFERRAL_STATUS_TONE[r.status] ?? "neutral") as ChipTone}>{r.status}</Chip>
                    <Select
                        value={r.status}
                        onChange={(v) => v && updateStatus(r.id, v)}
                        data={STATUS_OPTIONS}
                        disabled={updatingId === r.id}
                        className="w-[130px]"
                    />
                </div>
            ),
        },
    ];

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1200px] w-full mx-auto space-y-6">
                <p className="text-sm" style={{ color: c.textMuted }}>
                    Tracking only - who referred whom and their enrollment status. No reward or discount is applied automatically.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <StatCard label="Total referrals" value={stats.total} icon={<Share1 size={20} />} />
                    <StatCard label="Enrolled" value={stats.enrolled} icon={<CheckCircle1 size={20} />} delay={0.05} />
                    <StatCard label="Pending" value={stats.pending} icon={<UserMultiple1 size={20} />} delay={0.1} />
                    <StatCard label="Conversion rate" value={`${stats.rate.toFixed(1)}%`} icon={<CheckCircle1 size={20} />} delay={0.15} />
                </div>

                {leaderboard.length > 0 && (
                    <div className="rounded-2xl p-5" style={{ backgroundColor: c.surfaceCard, border: `1px solid ${c.border}` }}>
                        <p className="text-base font-semibold mb-3" style={{ color: c.textPrimary }}>Top referrers</p>
                        <div className="flex flex-col gap-2">
                            {leaderboard.slice(0, 5).map((row, i) => (
                                <div key={row.referrerId} className="flex items-center justify-between gap-3 text-sm">
                                    <div className="flex items-center gap-2.5">
                                        <span
                                            className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                                            style={{ backgroundColor: i === 0 ? colors.secondary : colors.primary }}
                                        >
                                            {i + 1}
                                        </span>
                                        <span className="font-medium">{row.referrerName}</span>
                                    </div>
                                    <span style={{ color: c.textMuted }}>{row.enrolled} enrolled / {row.total} referred</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {isLoading ? (
                    <p className="text-sm" style={{ color: c.textMuted }}>Loading referrals...</p>
                ) : (
                    <ManagementTable
                        rows={referrals}
                        columns={columns}
                        getId={(r) => r.id}
                        getSearchText={(r) => `${r.referrerName} ${r.referredName} ${r.referredEmail}`}
                        searchPlaceholder="Search by referrer or referred name..."
                        emptyMessage="No referrals yet."
                    />
                )}
            </div>
        </div>
    );
}
