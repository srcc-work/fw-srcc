"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Checkbox, TextInput } from "@/components/ui/FormFields";
import { useTeacherAction, useTeacherData } from "@/hooks/useTeacherApi";

export function WhatsAppSection() {
    const { data, mutate } = useTeacherData<{ available: boolean; phone: string; optedIn: boolean }>("/whatsapp/me");
    const { run, busy } = useTeacherAction();
    const [edit, setEdit] = useState<{ phone?: string; optedIn?: boolean }>({});
    const phone = edit.phone ?? data?.phone ?? "", optedIn = edit.optedIn ?? data?.optedIn ?? false;
    const save = async () => { if (await run("PUT", "/whatsapp/me", { phone, optedIn }, "WhatsApp choice saved.")) { await mutate(); setEdit({}); } };
    return (
        <section id="settings-whatsapp" className="grid grid-cols-1 scroll-mt-24 gap-x-10 gap-y-4 border-b border-slate-200 py-8 dark:border-slate-800 md:grid-cols-[12rem_1fr]">
            <div><h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">WhatsApp messages</h4><p className="mt-1 text-xs text-slate-500">Get SRCC updates on WhatsApp.</p></div>
            <div className="space-y-4">
                {data && !data.available && <p className="text-sm text-slate-500">WhatsApp messages have not started yet. Your choice is saved for when they do.</p>}
                <TextInput className="max-w-xs" label="WhatsApp number" value={phone} onChange={(v) => setEdit((e) => ({ ...e, phone: v }))} />
                <Checkbox label="I agree to get WhatsApp messages from SRCC about classes, doubts, leave and salary" checked={optedIn} onChange={(v) => setEdit((e) => ({ ...e, optedIn: v }))} />
                <p className="text-xs text-slate-500">You can stop at any time here, or by replying STOP.</p>
                <Button loading={busy} disabled={!data || !phone.trim()} onClick={save}>Save</Button>
            </div>
        </section>
    );
}
