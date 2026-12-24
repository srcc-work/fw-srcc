"use client";
import { useScreen } from "@/hooks/useScreen";
import { useState } from "react";
import useSWR from "swr";
import { apiFetch } from "@/lib/portal";
import { useNotifications } from "@/lib/toast";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { NumberInput, Select } from "@/components/ui/FormFields";
import { PAY_TYPE_LABEL, formatInr, type PayType, type TeacherPayProfile } from "./types";

const fetcher = async ([url, token]: [string, string]) => apiFetch(url, token);
const PAY_TYPE_OPTIONS = (Object.keys(PAY_TYPE_LABEL) as PayType[]).map((t) => ({ value: t, label: PAY_TYPE_LABEL[t] }));

function DefaultRateCard({ rate, token, onSaved }: { rate: number; token: string; onSaved: () => Promise<unknown> }) {
    const notifications = useNotifications();
    const [value, setValue] = useState<number | "">(rate);
    const [busy, setBusy] = useState(false);
    const dirty = value !== rate;
    const save = async () => {
        if (busy) return;
        if (value === "" || value < 0) { notifications.show({ color: "red", message: "Enter a rate of ₹0 or more." }); return; }
        setBusy(true);
        try {
            const res = await apiFetch("/admin/platform-settings", token, { method: "PATCH", body: JSON.stringify({ teacherPaymentDefaultRate: Math.round(value) }) });
            if (!res.success) throw new Error(res.error || "Failed to save rate");
            await onSaved();
            notifications.show({ color: "teal", message: "Default rate saved." });
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message });
        } finally { setBusy(false); }
    };
    return (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4 flex items-end gap-3 flex-wrap">
            <div className="flex-1 min-w-[220px]">
                <p className="text-sm font-semibold">Default rate per completed class</p>
                <p className="text-xs text-[var(--text-muted)]">Used for per-class teachers on batches without their own rate (set that in the batch&apos;s edit form).</p>
            </div>
            <div className="w-40"><NumberInput label="₹ per class" min={0} value={value} onChange={setValue} disabled={busy} /></div>
            <Button loading={busy} disabled={!dirty} onClick={save}>Save</Button>
        </div>
    );
}

function ProfileModal({ profile, token, onClose, onSaved }: { profile: TeacherPayProfile; token: string; onClose: () => void; onSaved: () => Promise<unknown> }) {
    const notifications = useNotifications();
    const [payType, setPayType] = useState<PayType>(profile.payType);
    const [salary, setSalary] = useState<number | "">(profile.baseSalary || "");
    const [share, setShare] = useState<number | "">(profile.sharePercent || "");
    const [error, setError] = useState<string | undefined>();
    const [busy, setBusy] = useState(false);

    const save = async () => {
        if (busy) return;
        const fixed = payType === "SALARIED" || payType === "SESSION";
        if (fixed && (salary === "" || salary <= 0)) { setError("Enter an amount above ₹0."); return; }
        if (payType === "PERCENTAGE" && (share === "" || share < 1 || share > 100)) { setError("Enter a share from 1 to 100%."); return; }
        setError(undefined);
        setBusy(true);
        try {
            const res = await apiFetch(`/admin/payroll/profiles/${profile.teacherId}`, token, {
                method: "PUT",
                body: JSON.stringify({ payType, baseSalary: fixed ? Math.round(Number(salary)) : 0, sharePercent: payType === "PERCENTAGE" ? Number(share) : 0 }),
            });
            if (!res.success) throw new Error(res.error || "Failed to save profile");
            await onSaved();
            notifications.show({ color: "teal", message: "Pay profile saved." });
            onClose();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message });
        } finally { setBusy(false); }
    };

    return (
        <Modal opened onClose={busy ? () => {} : onClose} title={profile.fullName || profile.email} size="sm" placement="drawer">
            <div className="flex flex-col gap-4">
                <Select label="Pay model" data={PAY_TYPE_OPTIONS} value={payType} onChange={(v) => setPayType((v as PayType) || "PER_CLASS")} disabled={busy} />
                {payType === "SALARIED" ? (
                    <NumberInput label="Fixed monthly salary (₹)" min={1} value={salary} onChange={(v) => { setSalary(v); setError(undefined); }} error={error} disabled={busy} />
                ) : payType === "SESSION" ? (
                    <NumberInput label="Amount for the whole session (₹)" min={1} value={salary} onChange={(v) => { setSalary(v); setError(undefined); }} error={error} disabled={busy} description="Paid once through a session run. This teacher is left out of monthly runs." />
                ) : payType === "PERCENTAGE" ? (
                    <NumberInput label="Share of fees (%)" min={1} max={100} value={share} onChange={(v) => { setShare(v); setError(undefined); }} error={error} disabled={busy} description="Counted on fees actually received in the month from the batches this teacher leads." />
                ) : (
                    <p className="text-sm text-[var(--text-muted)]">Paid per completed class at each batch&apos;s rate (or the default rate).</p>
                )}
                <div className="screen-actions">
                    <Button variant="outline" color="gray" onClick={onClose} disabled={busy}>Cancel</Button>
                    <Button loading={busy} onClick={save}>Save</Button>
                </div>
            </div>
        </Modal>
    );
}

export function ProfilesTab({ token }: { token: string }) {
    const { data, isLoading, mutate } = useSWR(token ? ["/admin/payroll/profiles", token] : null, fetcher);
    const teachers: TeacherPayProfile[] = data?.teachers || [];
    const [editing, setEditing] = useScreen<TeacherPayProfile | null>("pay-setup", null, (id) => teachers.find((x) => x.teacherId === id));

    const columns: ManagementTableColumn<TeacherPayProfile>[] = [
        {
            key: "teacher", label: "Teacher",
            render: (t) => (
                <div>
                    <p className="text-sm font-semibold truncate">{t.fullName || "Unknown"}</p>
                    <p className="text-xs truncate text-[var(--text-muted)]">{t.email}</p>
                </div>
            ),
        },
        { key: "payType", label: "Pay model", render: (t) => PAY_TYPE_LABEL[t.payType] },
        { key: "salary", label: "Salary or share", render: (t) => (t.payType === "SALARIED" ? `${formatInr(t.baseSalary)} a month` : t.payType === "SESSION" ? `${formatInr(t.baseSalary)} a session` : t.payType === "PERCENTAGE" ? `${t.sharePercent}%` : "-") },
        {
            key: "payout", label: "Payout details",
            render: (t) => <Chip tone={t.hasPayoutDetails ? "success" : "warning"}>{t.hasPayoutDetails ? "Added" : "Missing"}</Chip>,
        },
        {
            key: "actions", label: "",
            render: (t) => <div className="flex justify-end"><Button size="xs" variant="outline" color="gray" onClick={() => setEditing(t)}>Edit</Button></div>,
        },
    ];

    return (
        <div className="space-y-4">
            {data?.success && <DefaultRateCard key={data.defaultRate} rate={data.defaultRate ?? 0} token={token} onSaved={mutate} />}
            <ManagementTable
                rows={teachers}
                columns={columns}
                getId={(t) => t.teacherId}
                getSearchText={(t) => `${t.fullName || ""} ${t.email || ""}`}
                searchPlaceholder="Search teachers..."
                emptyMessage="No teachers yet."
                isLoading={isLoading}
            />
            {editing && <ProfileModal key={editing.teacherId} profile={editing} token={token} onClose={() => setEditing(null)} onSaved={mutate} />}
        </div>
    );
}
