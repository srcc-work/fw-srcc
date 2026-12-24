"use client";
import { useScreen } from "@/hooks/useScreen";
import { useState } from "react";
import useSWR from "swr";
import { apiFetch } from "@/lib/portal";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { GenerateRunModal } from "./GenerateRunModal";
import { RunDetail } from "./RunDetail";
import { formatInr, type PayrollRun } from "./types";

const fetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

export function RunsTab({ token, initialRunId }: { token: string; initialRunId?: string }) {
    const { data, isLoading, mutate } = useSWR(token ? ["/admin/payroll/runs", token] : null, fetcher);
    const runs: PayrollRun[] = data?.runs || [];
    const [selectedId, setSelectedId] = useState<string | null>(initialRunId ?? null);
    const [generating, setGenerating] = useScreen("new-run", false);

    if (selectedId) {
        return <RunDetail runId={selectedId} token={token} onBack={() => setSelectedId(null)} onRunsChanged={mutate} />;
    }

    const columns: ManagementTableColumn<PayrollRun>[] = [
        { key: "period", label: "Period", render: (r) => <span className="text-sm font-semibold">{r.periodLabel}</span> },
        { key: "status", label: "Status", render: (r) => <Chip tone={r.status === "FINALIZED" ? "success" : "neutral"}>{r.status}</Chip> },
        { key: "teachers", label: "Teachers", render: (r) => r.teacherCount },
        { key: "net", label: "Total net", render: (r) => formatInr(r.totalNet) },
        { key: "paid", label: "Paid", render: (r) => (r.status === "DRAFT" ? "n/a" : `${r.paidCount}/${r.teacherCount} (${formatInr(r.paidNet)})`) },
        {
            key: "actions", label: "",
            render: (r) => <div className="flex justify-end"><Button size="xs" variant="outline" color="gray" onClick={() => setSelectedId(r.id)}>{r.status === "DRAFT" ? "Edit" : "Open"}</Button></div>,
        },
    ];

    return (
        <div className="space-y-4">
            <p className="text-sm text-[var(--text-muted)] max-w-2xl">
                    One run per month, plus one per academic session for teachers paid by the session. Generate a draft, add bonuses/incentives/deductions, finalize, then record each transfer (with proof) to mark it paid.
                </p>
            <ManagementTable
                rows={runs}
                columns={columns}
                getId={(r) => r.id}
                getSearchText={(r) => r.periodLabel}
                searchPlaceholder="Search runs..."
                emptyMessage="No payroll runs yet. Generate the first one."
                onRowClick={(r) => setSelectedId(r.id)}
                isLoading={isLoading}
                toolbar={<Button onClick={() => setGenerating(true)} disabled={!data?.currentPeriod}>Generate run</Button>}
            />
            {data?.currentPeriod && (
                <GenerateRunModal
                    opened={generating}
                    currentPeriod={data.currentPeriod}
                    existingPeriods={runs.map((r) => r.sessionId ?? r.period)}
                    token={token}
                    onClose={() => setGenerating(false)}
                    onCreated={async (id) => { await mutate(); setGenerating(false); setSelectedId(id); }}
                />
            )}
        </div>
    );
}
