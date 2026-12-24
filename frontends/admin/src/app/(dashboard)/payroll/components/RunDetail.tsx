"use client";
import { useScreen } from "@/hooks/useScreen";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { Wallet2, Check, ClockThree } from "@tailgrids/icons";
import { apiFetch } from "@/lib/portal";
import { useNotifications } from "@/lib/toast";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { Button } from "@/components/ui/Button";
import { Chip, PAYSLIP_STATUS_TONE } from "@/components/ui/Chip";
import { Select } from "@/components/ui/FormFields";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { PayslipModal } from "./PayslipModal";
import { PAY_TYPE_LABEL, formatInr, type Payslip, type PayrollRunDetail, type TeacherPayProfile } from "./types";

const fetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

export function RunDetail({ runId, token, onBack, onRunsChanged }: { runId: string; token: string; onBack: () => void; onRunsChanged: () => Promise<unknown> }) {
    const notifications = useNotifications();
    const confirm = useConfirm();
    const { data, isLoading, mutate } = useSWR(token ? [`/admin/payroll/runs/${runId}`, token] : null, fetcher);
    const run: PayrollRunDetail | undefined = data?.run;
    const payslips: Payslip[] = useMemo(() => data?.payslips || [], [data]);
    const [openId, setOpenId] = useScreen<string | null>("payslip", null, (id) => id);
    const [busy, setBusy] = useState<string | null>(null);
    const [addTeacher, setAddTeacher] = useState<string | null>(null);
    const { data: profileData } = useSWR(run?.status === "DRAFT" ? ["/admin/payroll/profiles", token] : null, fetcher);

    // Derived from the live list so the modal always shows the refetched row.
    const openPayslip = payslips.find((p) => p.id === openId) ?? null;
    const draft = run?.status === "DRAFT";

    const refresh = async () => { await Promise.all([mutate(), onRunsChanged()]); };

    const act = async (key: string, path: string, method: string, success: string, after?: () => void) => {
        if (busy) return;
        setBusy(key);
        try {
            const res = await apiFetch(path, token, { method });
            if (!res.success) throw new Error(res.error || "Request failed");
            await refresh();
            notifications.show({ color: "teal", message: success });
            after?.();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Something went wrong." });
        } finally { setBusy(null); }
    };

    const addToRun = async () => {
        if (busy || !addTeacher) return;
        setBusy("add");
        try {
            const res = await apiFetch(`/admin/payroll/runs/${runId}/payslips`, token, { method: "POST", body: JSON.stringify({ teacherId: addTeacher }) });
            if (!res.success) throw new Error(res.error || "Failed to add teacher");
            await refresh();
            setAddTeacher(null);
            notifications.show({ color: "teal", message: "Teacher added to the run." });
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message });
        } finally { setBusy(null); }
    };

    const stats = useMemo(() => {
        const net = payslips.reduce((s, p) => s + p.netAmount, 0);
        const paid = payslips.filter((p) => p.status === "PAID");
        return { net, paidCount: paid.length, paidNet: paid.reduce((s, p) => s + p.netAmount, 0) };
    }, [payslips]);

    const addable = useMemo(() => {
        const inRun = new Set(payslips.map((p) => p.teacherId));
        return ((profileData?.teachers || []) as TeacherPayProfile[])
            .filter((t) => !inRun.has(t.teacherId) && (t.payType === "SESSION") === !!run?.sessionId)
            .map((t) => ({ value: t.teacherId, label: t.fullName || t.email }));
    }, [payslips, profileData, run?.sessionId]);

    const columns: ManagementTableColumn<Payslip>[] = [
        {
            key: "teacher", label: "Teacher",
            render: (p) => (
                <div>
                    <p className="text-sm font-semibold truncate">{p.teacherName || "Unknown"}</p>
                    <p className="text-xs truncate text-[var(--text-muted)]">{p.teacherEmail}</p>
                </div>
            ),
        },
        { key: "model", label: "Pay model", render: (p) => PAY_TYPE_LABEL[p.payType] },
        { key: "classes", label: "Classes", render: (p) => p.classesCompleted },
        { key: "earnings", label: "Earnings", render: (p) => formatInr(p.earningsAmount) },
        {
            key: "adjust", label: "Adjustments",
            render: (p) => {
                const net = p.bonusTotal + p.incentiveTotal - p.deductionTotal;
                return net === 0 ? "n/a" : `${net > 0 ? "+" : "−"} ${formatInr(Math.abs(net))}`;
            },
        },
        { key: "net", label: "Net pay", render: (p) => <span className="text-sm font-semibold">{formatInr(p.netAmount)}</span> },
        { key: "status", label: "Status", render: (p) => <Chip tone={PAYSLIP_STATUS_TONE[p.status] ?? "neutral"}>{p.status}</Chip> },
        {
            key: "actions", label: "",
            render: (p) => (
                <div className="flex justify-end">
                    <Button size="xs" variant="outline" color="gray" onClick={() => setOpenId(p.id)}>
                        {draft ? "Edit" : p.status === "FINALIZED" ? "Pay" : "View"}
                    </Button>
                </div>
            ),
        },
    ];

    if (isLoading) return <p className="text-sm text-[var(--text-muted)]">Loading run...</p>;
    if (!run) return (
        <div className="space-y-3">
            <p className="text-sm text-red-600">{data?.error || "Could not load this run."}</p>
            <Button variant="outline" color="gray" onClick={onBack}>Back to runs</Button>
        </div>
    );

    return (
        <div className="space-y-5">
            <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3">
                    <Button variant="outline" color="gray" size="sm" onClick={onBack}>All runs</Button>
                    <h2 className="text-lg font-semibold">{run.periodLabel}</h2>
                    <Chip tone={draft ? "neutral" : "success"}>{run.status}</Chip>
                </div>
                {draft && (
                    <div className="flex items-center gap-2 flex-wrap">
                        <Button variant="outline" color="red" size="sm" loading={busy === "delete"} disabled={!!busy}
                            onClick={async () => { if (await confirm({ title: "Delete draft run", message: `Delete the draft run for ${run.periodLabel}? This can't be undone.`, confirmLabel: "Delete draft" })) act("delete", `/admin/payroll/runs/${runId}`, "DELETE", "Draft run deleted.", onBack); }}>
                            Delete draft
                        </Button>
                        <Button variant="outline" size="sm" loading={busy === "recompute"} disabled={!!busy}
                            onClick={() => act("recompute", `/admin/payroll/runs/${runId}/recompute`, "POST", "Earnings recomputed.")}>
                            Recompute earnings
                        </Button>
                        <Button size="sm" loading={busy === "finalize"} disabled={!!busy || payslips.length === 0}
                            onClick={async () => { if (await confirm({ title: "Finalize run", message: `Finalize ${run.periodLabel}? Amounts lock and teachers are notified.`, confirmLabel: "Finalize", danger: false })) act("finalize", `/admin/payroll/runs/${runId}/finalize`, "POST", "Run finalized. Teachers notified."); }}>
                            Finalize run
                        </Button>
                    </div>
                )}
            </div>

            {draft && run.isCurrentMonth && (
                <p className="text-sm text-amber-700 dark:text-amber-400">This {run.sessionId ? "session" : "month"} is still in progress. Recompute just before finalizing so late classes and leave are counted.</p>
            )}

            <StatStrip>
                <StatCard label="Payslips" value={payslips.length} icon={<ClockThree size={20} />} />
                <StatCard label="Total net payable" value={formatInr(stats.net)} icon={<Wallet2 size={20} />} />
                <StatCard label="Paid so far" value={`${formatInr(stats.paidNet)} (${stats.paidCount}/${payslips.length})`} icon={<Check size={20} />} />
            </StatStrip>

            <ManagementTable
                rows={payslips}
                columns={columns}
                getId={(p) => p.id}
                getSearchText={(p) => `${p.teacherName || ""} ${p.teacherEmail || ""}`}
                searchPlaceholder="Search teachers..."
                emptyMessage="No payslips in this run."
                onRowClick={(p) => setOpenId(p.id)}
                toolbar={draft && addable.length > 0 ? (
                    <div className="flex items-center gap-2">
                        <div className="w-56"><Select placeholder="Add a teacher to this run" data={addable} value={addTeacher} onChange={setAddTeacher} disabled={busy === "add"} /></div>
                        <Button variant="outline" loading={busy === "add"} disabled={!addTeacher || !!busy} onClick={addToRun}>Add</Button>
                    </div>
                ) : undefined}
            />

            <PayslipModal
                key={openPayslip?.id ?? "none"}
                payslip={openPayslip}
                periodLabel={run.periodLabel}
                token={token}
                onClose={() => setOpenId(null)}
                onChanged={refresh}
            />
        </div>
    );
}
