"use client";
import { useScreen } from "@/hooks/useScreen";
import { useState } from "react";
import { ManagementTable } from "@/components/ManagementTable";
import { Button } from "@/components/ui/Button";
import { Chip, type ChipTone } from "@/components/ui/Chip";
import { Checkbox, Switch, Tabs, TextInput } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { useAdminAction, useAdminData } from "@/hooks/useAdminApi";
import { fmtDateTime } from "@/lib/format";

interface Person { id: string; fullName: string; role: string; phone: string | null; optedIn: boolean; source: string | null }
interface Message { id: string; name: string | null; direction: string; phone: string; title: string; body: string; status: string; error: string | null; createdAt: string }
interface Data { configured: boolean; webhookReady: boolean; settings: { enabled: boolean; categories: string[] }; people: Person[]; messages: Message[] }

const CATEGORIES: Record<string, string> = { CLASS: "Class reminders and live classes", SCHEDULE: "Timetable, leave and substitutes", EXAM: "Tests and homework", BATCH: "Batch changes", ENROLLMENT: "Admissions", SYSTEM: "Doubts, fees, salary and certificates", BROADCAST: "Announcements" };
const STATUS: Record<string, [string, ChipTone]> = { QUEUED: ["Waiting", "neutral"], SENDING: ["Sending", "neutral"], SENT: ["Sent", "info"], DELIVERED: ["Delivered", "success"], READ: ["Read", "success"], FAILED: ["Not sent", "danger"], RECEIVED: ["Received", "brand"] };
const SOURCE: Record<string, string> = { SELF: "Chose this themselves", OFFICE: "Recorded by the office", WHATSAPP: "Replied on WhatsApp" };

function PersonModal({ person, onClose, onDone }: { person: Person; onClose: () => void; onDone: () => void }) {
    const { run, busy } = useAdminAction();
    const [phone, setPhone] = useState(person.phone ?? "");
    const [optedIn, setOptedIn] = useState(person.optedIn);
    const [agreed, setAgreed] = useState(false);
    const save = async () => { if (await run("PUT", `/admin/whatsapp/contacts/${person.id}`, { phone, optedIn, consentConfirmed: agreed }, "Saved.")) { onDone(); onClose(); } };
    return (
        <Modal opened onClose={onClose} title={person.fullName} size="sm">
            <div className="flex flex-col gap-4">
                <TextInput label="WhatsApp number" description={person.role === "Student" ? "A parent's number can be used if the parent agreed." : undefined} value={phone} onChange={setPhone} />
                <Switch label="Send WhatsApp messages" checked={optedIn} onChange={setOptedIn} />
                {optedIn && <Checkbox label="The owner of this number agreed to get WhatsApp messages from SRCC" checked={agreed} onChange={setAgreed} />}
                <div className="screen-actions"><Button variant="outline" color="gray" onClick={onClose}>Cancel</Button><Button loading={!!busy} disabled={!phone.trim() || (optedIn && !agreed)} onClick={save}>Save</Button></div>
            </div>
        </Modal>
    );
}

export default function WhatsAppPage() {
    const { data, isLoading, mutate } = useAdminData<Data>("/admin/whatsapp");
    const { run, busy } = useAdminAction();
    const [tab, setTab] = useState("people");
    const [person, setPerson] = useScreen<Person | null>("person", null);
    const [testPhone, setTestPhone] = useState("");
    const settings = data?.settings ?? { enabled: false, categories: [] };
    const save = async (next: Partial<Data["settings"]>) => { if (await run("PUT", "/admin/whatsapp/settings", { ...settings, ...next }, "Settings saved.")) mutate(); };
    return (
        <div className="mx-auto w-full max-w-[1280px] space-y-5 p-6">
            {data && !data.configured && <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-700"><b>WhatsApp is not connected.</b> Add the Meta access token and phone number ID on the server, then send yourself a test message here. You can record who agreed in the meantime.</p>}
            {data?.configured && !data.webhookReady && <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-700"><b>Replies are not connected.</b> Messages can go out, but delivery status, STOP replies and doubts sent on WhatsApp will not arrive until the webhook is set up.</p>}
            <Tabs value={tab} onChange={setTab} items={[{ value: "people", label: "People" }, { value: "messages", label: "Messages" }, { value: "settings", label: "Settings" }]} />
            {tab === "people" && (
                <ManagementTable rows={data?.people ?? []} isLoading={isLoading} getId={(p) => p.id} getSearchText={(p) => `${p.fullName} ${p.phone ?? ""} ${p.role}`} searchPlaceholder="Search by name or number..." emptyMessage="Nobody here yet."
                    columns={[
                        { key: "n", label: "Name", render: (p) => <div><p className="font-semibold">{p.fullName}</p><p className="text-xs text-[var(--text-muted)]">{p.role}</p></div> },
                        { key: "p", label: "Number", render: (p) => p.phone || "-" },
                        { key: "o", label: "WhatsApp", render: (p) => <div><Chip tone={p.optedIn ? "success" : "neutral"}>{p.optedIn ? "On" : "Off"}</Chip>{p.source && <p className="mt-1 text-xs text-[var(--text-muted)]">{SOURCE[p.source]}</p>}</div> },
                        { key: "a", label: "", render: (p) => <Button size="xs" variant="outline" onClick={() => setPerson(p)}>Change</Button> },
                    ]} />
            )}
            {tab === "messages" && (
                <ManagementTable rows={data?.messages ?? []} isLoading={isLoading} getId={(m) => m.id} getSearchText={(m) => `${m.name ?? ""} ${m.phone} ${m.title} ${m.body}`} searchPlaceholder="Search messages..." emptyMessage="No messages yet."
                    columns={[
                        { key: "w", label: "Person", render: (m) => <div><p className="font-semibold">{m.name ?? m.phone}</p><p className="text-xs text-[var(--text-muted)]">{fmtDateTime(m.createdAt)}</p></div> },
                        { key: "m", label: "Message", render: (m) => <div className="max-w-md"><p className="font-semibold">{m.title}</p><p className="line-clamp-2 text-xs text-[var(--text-muted)]">{m.body}</p></div> },
                        { key: "s", label: "Status", render: (m) => <div><Chip tone={STATUS[m.status]?.[1] ?? "neutral"}>{STATUS[m.status]?.[0] ?? m.status}</Chip>{m.error && <p className="mt-1 max-w-xs text-xs text-[var(--text-muted)]">{m.error}</p>}</div> },
                        { key: "r", label: "", render: (m) => (m.status === "FAILED" ? <Button size="xs" variant="outline" disabled={!!busy} onClick={async () => { await run("POST", `/admin/whatsapp/messages/${m.id}/retry`); mutate(); }}>Send again</Button> : null) },
                    ]} />
            )}
            {tab === "settings" && data && (
                <div className="grid gap-5 md:grid-cols-2">
                    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700">
                        <Switch label="Send WhatsApp messages" description="Only people who agreed get messages." checked={settings.enabled} disabled={!!busy || !data.configured} onChange={(enabled) => save({ enabled })} />
                        <div className="space-y-2"><p className="text-sm font-semibold">Send messages about</p>{Object.entries(CATEGORIES).map(([k, label]) => <div key={k}><Checkbox label={label} checked={settings.categories.includes(k)} onChange={(on) => save({ categories: on ? [...settings.categories, k] : settings.categories.filter((c) => c !== k) })} /></div>)}</div>
                    </section>
                    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700">
                        <p className="text-sm font-semibold">Send a test message</p>
                        <TextInput label="Your WhatsApp number" value={testPhone} onChange={setTestPhone} />
                        <Button disabled={!data.configured || !testPhone.trim()} loading={busy === "/admin/whatsapp/test"} onClick={async () => { await run("POST", "/admin/whatsapp/test", { phone: testPhone }, "Test message sent."); mutate(); }}>Send test</Button>
                    </section>
                </div>
            )}
            {person && <PersonModal person={person} onClose={() => setPerson(null)} onDone={mutate} />}
        </div>
    );
}
