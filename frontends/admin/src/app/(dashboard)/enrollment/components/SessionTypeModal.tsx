"use client";
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { TextInput, NumberInput, Checkbox } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";

export interface SessionType {
    id: string;
    name: string;
    durationMinutes: number;
    feeAmount: number;
    active: boolean;
}

export function SessionTypeModal({
    sessionType,
    opened,
    token,
    onClose,
    onSaved,
}: {
    sessionType: SessionType | null;
    opened: boolean;
    token: string;
    onClose: () => void;
    onSaved: () => void;
}) {
    const notifications = useNotifications();
    const [name, setName] = useState("");
    const [durationMinutes, setDurationMinutes] = useState<number | "">(30);
    const [feeAmount, setFeeAmount] = useState<number | "">(0);
    const [active, setActive] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!opened) return;
        setName(sessionType?.name || "");
        setDurationMinutes(sessionType?.durationMinutes ?? 30);
        setFeeAmount(sessionType?.feeAmount ?? 0);
        setActive(sessionType?.active ?? true);
    }, [opened, sessionType]);

    const save = async () => {
        if (!name.trim()) {
            notifications.show({ title: "Missing name", message: "Give the session type a name.", color: "gray" });
            return;
        }
        setSaving(true);
        try {
            const body = { name: name.trim(), durationMinutes: Number(durationMinutes) || 30, feeAmount: Number(feeAmount) || 0, active };
            const res = sessionType
                ? await apiFetch(`/admin/counselling-session-types/${sessionType.id}`, token, { method: "PATCH", body: JSON.stringify(body) })
                : await apiFetch("/admin/counselling-session-types", token, { method: "POST", body: JSON.stringify(body) });
            if (!res.success) throw new Error(res.error || "Failed to save session type");
            notifications.show({ title: "Saved", message: `"${name.trim()}" saved.`, color: "teal" });
            onSaved();
            onClose();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal opened={opened} onClose={onClose} title={sessionType ? "Edit session type" : "New session type"} size="sm" placement="drawer">
            <div className="flex flex-col gap-4">
                <TextInput label="Name" required placeholder="e.g. 15-min Intro Call" value={name} onChange={setName} />
                <NumberInput label="Duration (minutes)" min={5} value={durationMinutes} onChange={setDurationMinutes} />
                <NumberInput label="Fee (₹, 0 = free)" min={0} value={feeAmount} onChange={setFeeAmount} />
                <Checkbox label="Active (bookable on the public site)" checked={active} onChange={setActive} />
                <div className="flex items-center justify-end gap-2 mt-1">
                    <Button variant="outline" color="gray" onClick={onClose} disabled={saving}>Cancel</Button>
                    <Button loading={saving} onClick={save}>Save</Button>
                </div>
            </div>
        </Modal>
    );
}
