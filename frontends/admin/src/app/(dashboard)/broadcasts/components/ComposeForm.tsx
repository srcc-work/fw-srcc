"use client";

import { useState } from "react";
import { TextInput, Textarea, Checkbox } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { useNotifications } from "@/lib/toast";
import { Send1, Link1AngularRight, ChevronDown, ChevronUp } from "@tailgrids/icons";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import type { TargetRole, BroadcastFilters, Recipient } from "./RecipientPicker";

// Kept in sync with broadcastControllers.ts's buildVars() server-side -
// these are the only tokens that actually resolve at send time.
const VARS_BY_ROLE: Record<TargetRole, string[]> = {
    STUDENT: ["name", "email", "grade", "city"],
    TEACHER: ["name", "email", "subjects"],
    ADMIN: ["name", "email"],
};

function renderTemplate(template: string, vars: Record<string, string>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (_m, key) => vars[key] ?? "");
}

export function ComposeForm({
    role,
    filters,
    recipients,
    selectedIds,
    onSent,
}: {
    role: TargetRole;
    filters: BroadcastFilters;
    recipients: Recipient[];
    selectedIds: Set<string>;
    onSent: () => void;
}) {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const notifications = useNotifications();

    const [subject, setSubject] = useState("");
    const [message, setMessage] = useState("");
    const [actionOpen, setActionOpen] = useState(false);
    const [actionUrl, setActionUrl] = useState("");
    const [actionHighlightId, setActionHighlightId] = useState("");
    const [channels, setChannels] = useState<string[]>(["IN_APP"]);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [sending, setSending] = useState(false);

    const selected = recipients.filter((r) => selectedIds.has(r.id));
    const sampleRecipient = selected[0];
    const previewVars = sampleRecipient ? { name: sampleRecipient.name, email: sampleRecipient.email, ...sampleRecipient.extra } : {};

    const insertVar = (v: string) => setMessage((m) => `${m}{{${v}}}`);

    const toggleChannel = (value: string) => {
        setChannels((prev) => (prev.includes(value) ? prev.filter((c) => c !== value) : [...prev, value]));
    };

    const canSend = subject.trim().length > 0 && message.trim().length > 0 && selected.length > 0 && channels.length > 0;

    const handleSend = async () => {
        setSending(true);
        try {
            const res = await apiFetch("/admin/broadcasts/send", token, {
                method: "POST",
                body: JSON.stringify({
                    subject,
                    messageTemplate: message,
                    targetRole: role,
                    filters,
                    recipientUserIds: [...selectedIds],
                    channels,
                    actionUrl: actionUrl.trim() || undefined,
                    actionHighlightId: actionHighlightId.trim() || undefined,
                }),
            });
            notifications.show({
                title: "Broadcast sent",
                message: `Delivered to ${res.recipientCount} recipient(s).`,
                color: "teal",
            });
            setSubject("");
            setMessage("");
            setActionUrl("");
            setActionHighlightId("");
            setConfirmOpen(false);
            onSent();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSending(false);
        }
    };

    return (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/40">
            <div className="grid lg:grid-cols-[minmax(0,1fr)_300px]">
                <div className="flex flex-col gap-4 p-5">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Write message</h3>
                    <TextInput
                        label="Subject"
                        placeholder="e.g. New feature: dark mode is here!"
                        value={subject}
                        onChange={setSubject}
                        required
                    />
                    <div className="flex flex-col gap-1.5">
                        <Textarea
                            label="Message"
                            placeholder="Hi {{name}}, ..."
                            minRows={6}
                            value={message}
                            onChange={setMessage}
                        />
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs text-slate-500">Insert variable:</span>
                            {VARS_BY_ROLE[role].map((v) => (
                                <button
                                    key={v}
                                    type="button"
                                    onClick={() => insertVar(v)}
                                    className="rounded-md border border-slate-300 px-2 py-0.5 font-mono text-xs text-slate-600 hover:border-[#11224E] hover:text-[#11224E] dark:border-slate-700 dark:text-slate-300"
                                >
                                    {`{{${v}}}`}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div>
                        <button
                            type="button"
                            onClick={() => setActionOpen((o) => !o)}
                            aria-expanded={actionOpen}
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#11224E] hover:underline dark:text-white"
                        >
                            <Link1AngularRight size={14} />
                            Action link (optional)
                            {actionOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>
                        {actionOpen && (
                            <div className="mt-3 flex flex-col gap-4 sm:flex-row">
                                <TextInput
                                    label="Target URL"
                                    placeholder="/batches or /exercises"
                                    value={actionUrl}
                                    onChange={setActionUrl}
                                    className="flex-1"
                                />
                                <TextInput
                                    label="Element ID (advanced, optional)"
                                    placeholder="e.g. a batch or exam id"
                                    description={'Deep-links via ?highlight=<id> against a matching id="{prefix}-<id>" on the target page - not validated.'}
                                    value={actionHighlightId}
                                    onChange={setActionHighlightId}
                                    className="flex-1"
                                />
                            </div>
                        )}
                    </div>
                </div>

                <aside className="flex flex-col gap-5 border-t border-slate-200 bg-slate-50 p-5 lg:border-l lg:border-t-0 dark:border-slate-800 dark:bg-slate-900/60">
                    <div>
                        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Delivery</h3>
                        <div className="flex flex-col gap-2">
                            <Checkbox label="In-app notification" checked={channels.includes("IN_APP")} onChange={() => toggleChannel("IN_APP")} />
                            <Checkbox label="Email" checked={channels.includes("EMAIL")} onChange={() => toggleChannel("EMAIL")} />
                        </div>
                    </div>
                    <div className="min-h-0 flex-1">
                        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Preview</h3>
                        {sampleRecipient && (subject || message) ? (
                            <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-950">
                                <p className="mb-1 text-xs text-slate-500">For {sampleRecipient.name}</p>
                                <p className="text-sm font-bold">{renderTemplate(subject, previewVars)}</p>
                                <p className="mt-1 whitespace-pre-wrap text-sm">{renderTemplate(message, previewVars)}</p>
                            </div>
                        ) : (
                            <p className="text-xs text-slate-500">Select a recipient and start writing to see a rendered preview.</p>
                        )}
                    </div>
                    <div className="flex flex-col gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
                        <p className="text-sm text-slate-500">
                            <span className="font-semibold text-[#11224E] dark:text-white">{selected.length}</span> selected
                        </p>
                        <Button
                            fullWidth
                            leftSection={<Send1 size={16} />}
                            disabled={!canSend}
                            onClick={() => setConfirmOpen(true)}
                        >
                            Send to {selected.length} {selected.length === 1 ? "person" : "people"}
                        </Button>
                    </div>
                </aside>
            </div>

            <ConfirmModal
                opened={confirmOpen}
                onClose={() => setConfirmOpen(false)}
                title="Send this broadcast?"
                message={`This sends "${subject}" to ${selected.length} ${role.toLowerCase()}(s) via ${channels.join(" + ").toLowerCase().replace("in_app", "in-app")}. This can't be undone.`}
                confirmLabel="Send"
                danger={false}
                loading={sending}
                onConfirm={handleSend}
            />
        </div>
    );
}
