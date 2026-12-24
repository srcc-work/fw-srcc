"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { NumberInput, Switch } from "@/components/ui/FormFields";
import { useAdminAction, useAdminData } from "@/hooks/useAdminApi";

interface Settings { studentReward: number | ""; teacherBonus: number | ""; requiresPayment: boolean }

export function ReferralSettings() {
    const { data, mutate } = useAdminData<{ settings: Settings }>("/admin/referral-settings");
    const { run, busy } = useAdminAction();
    const [draft, setDraft] = useState<Settings | null>(null);
    const f = draft ?? data?.settings;
    if (!f) return null;
    const save = async () => {
        if (await run("PUT", "/admin/referral-settings", f, "Referral rewards saved.")) { await mutate(); setDraft(null); }
    };
    return (
        <section className="flex flex-wrap items-end gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-5">
            <NumberInput className="w-[180px]" label="Student reward (₹)" min={0} value={f.studentReward} onChange={(studentReward) => setDraft({ ...f, studentReward })} />
            <NumberInput className="w-[180px]" label="Teacher bonus (₹)" min={0} value={f.teacherBonus} onChange={(teacherBonus) => setDraft({ ...f, teacherBonus })} />
            <Switch className="min-w-[260px] flex-1" label="Wait for the first fee payment" description="Off: the reward is given as soon as the new student is admitted." checked={f.requiresPayment} onChange={(requiresPayment) => setDraft({ ...f, requiresPayment })} />
            <Button loading={!!busy} disabled={!draft} onClick={save}>Save</Button>
            <p className="w-full text-xs text-[var(--text-muted)]">A student&apos;s reward is taken off their own fees. A teacher&apos;s bonus is added to their next payroll. Changes apply to new admissions only.</p>
        </section>
    );
}
