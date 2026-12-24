"use client";
import { useState } from "react";
import useSWR from "swr";
import { Button } from "@/components/ui/Button";
import { Checkbox, TextInput } from "@/components/ui/FormFields";
import { apiFetch } from "@/lib/portal";
import { useNotifications } from "@/lib/toast";

export function WhatsAppSettings({ token }: { token?: string }) {
    const notifications = useNotifications();
    const { data, mutate } = useSWR(token ? ["/whatsapp/me", token] : null, ([url, t]: [string, string]) => apiFetch(url, t));
    const [edit, setEdit] = useState<{ phone?: string; optedIn?: boolean }>({});
    const [busy, setBusy] = useState(false);
    const phone: string = edit.phone ?? data?.phone ?? "", optedIn: boolean = edit.optedIn ?? data?.optedIn ?? false;
    const save = async () => {
        setBusy(true);
        try {
            await apiFetch("/whatsapp/me", token!, { method: "PUT", body: JSON.stringify({ phone, optedIn }) });
            await mutate(); setEdit({});
            notifications.show({ color: "teal", message: "WhatsApp choice saved." });
        } catch (err: any) { notifications.show({ color: "red", message: err.message || "Something went wrong." }); } finally { setBusy(false); }
    };
    return (
        <div className="space-y-4">
            {data && !data.available && <p className="text-sm text-slate-500">WhatsApp messages have not started yet. Your choice is saved for when they do.</p>}
            <TextInput className="max-w-xs" label="WhatsApp number" value={phone} onChange={(v) => setEdit((e) => ({ ...e, phone: v }))} />
            <Checkbox label="I agree to get WhatsApp messages from SRCC about classes, doubts, tests and fees" checked={optedIn} onChange={(v) => setEdit((e) => ({ ...e, optedIn: v }))} />
            <p className="text-xs text-slate-500">You can stop at any time here, or by replying STOP. You can also ask a doubt by sending DOUBT and your question to the same number.</p>
            <Button loading={busy} disabled={!data || !phone.trim()} onClick={save}>Save</Button>
        </div>
    );
}
