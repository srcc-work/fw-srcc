"use client";
import { useScreen } from "@/hooks/useScreen";
import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { Wallet2 } from "@tailgrids/icons";
import { apiFetch } from "@/lib/portal";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { PageTransition, formatCurrency } from "@/modules/teacher/components";
import { MetricRibbon } from "@/components/ui/MetricRibbon";
import { PageShell } from "@/components/PageShell";
import CurrentMonthCard from "./components/CurrentMonthCard";
import PayslipsList from "./components/PayslipsList";
import PayslipDetailModal from "./components/PayslipDetailModal";
import PayoutDetailsCard from "./components/PayoutDetailsCard";
import LegacyHistory from "./components/LegacyHistory";
import type { CurrentPayroll, PayslipSummary } from "./components/types";

const fetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

export default function Earnings() {
    const { session, fullName, email, phone } = useTeacher();
    const token = session?.access_token || "";
    const highlightId = useSearchParams().get("highlight") || undefined;
    const [openId, setOpenId] = useScreen<string | null>("payslip", null, (id) => id);

    const current = useSWR(token ? ["/teacher/payroll/current", token] : null, fetcher);
    const slips = useSWR(token ? ["/teacher/payslips", token] : null, fetcher);
    const payslips: PayslipSummary[] = useMemo(() => slips.data?.payslips || [], [slips.data]);

    const stats = useMemo(() => ({
        awaiting: payslips.filter((p) => p.status === "FINALIZED").reduce((s, p) => s + p.netAmount, 0),
        paid: payslips.filter((p) => p.status === "PAID").reduce((s, p) => s + p.netAmount, 0),
    }), [payslips]);
    const currentData: CurrentPayroll | undefined = current.data?.success ? current.data : undefined;

    return (
        <PageTransition>
            <PageShell title="Earnings & Payroll" icon={<Wallet2 size={20} />}>
                <div className="w-full p-4 sm:p-6 max-w-[1280px] mx-auto flex flex-col gap-6 pb-10">
                    <MetricRibbon
                        metrics={[
                            { key: "paid", label: "Paid to date", value: formatCurrency(stats.paid), hint: "From issued payslips" },
                            { key: "awaiting", label: "Awaiting payment", value: formatCurrency(stats.awaiting), hint: "Issued payslips not yet paid" },
                            {
                                key: "month",
                                label: currentData ? `${currentData.periodLabel} so far` : "This month so far",
                                value: currentData ? formatCurrency(currentData.earningsAmount) : "-",
                                hint: "Estimate, before adjustments",
                            },
                        ]}
                    />

                    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
                        <PayslipsList payslips={payslips} isLoading={slips.isLoading} highlightId={highlightId} onOpen={setOpenId} />
                        <aside className="flex flex-col gap-6">
                            <CurrentMonthCard data={currentData} isLoading={current.isLoading} />
                            {token && <PayoutDetailsCard token={token} defaultName={fullName} defaultEmail={email} defaultPhone={phone} />}
                            {token && <LegacyHistory token={token} />}
                        </aside>
                    </div>
                </div>
                {openId && token && <PayslipDetailModal token={token} payslipId={openId} onClose={() => setOpenId(null)} />}
            </PageShell>
        </PageTransition>
    );
}
