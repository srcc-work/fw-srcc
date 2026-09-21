"use client";

import { useState } from "react";
import { TextInput, Textarea, Checkbox, Divider } from "@/components/ui/FormFields";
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
        <div className="flex flex-col gap-4">
            <Divider label="Compose" />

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
                    minRows={4}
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
                            className="text-xs rounded-full border border-slate-300 px-2 py-0.5 text-slate-600 hover:bg-slate-50"
                        >
                            {`{{${v}}}`}
                        </button>
                    ))}
                </div>
            </div>

            <Button
                variant="outline"
                size="xs"
                className="w-fit"
                leftSection={<Link1AngularRight size={14} />}
                onClick={() => setActionOpen((o) => !o)}
            >
                Add action link (optional)
                {actionOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </Button>
            {actionOpen && (
                <div className="flex flex-col sm:flex-row gap-4">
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

            <div>
                <span className="block text-sm font-medium mb-1.5">Delivery channels</span>
                <div className="flex items-center gap-5">
                    <Checkbox label="In-app notification" checked={channels.includes("IN_APP")} onChange={() => toggleChannel("IN_APP")} />
                    <Checkbox label="Email" checked={channels.includes("EMAIL")} onChange={() => toggleChannel("EMAIL")} />
                </div>
            </div>

            {sampleRecipient && (subject || message) && (
                <div className="rounded-xl border border-slate-200 p-4">
                    <p className="text-xs text-slate-500 mb-1">Preview (rendered for {sampleRecipient.name})</p>
                    <p className="text-sm font-bold">{renderTemplate(subject, previewVars)}</p>
                    <p className="text-sm mt-1 whitespace-pre-wrap">{renderTemplate(message, previewVars)}</p>
                </div>
            )}

            <div className="flex items-center justify-end gap-3">
                <span className="inline-flex items-center text-sm font-medium rounded-full px-3 py-1" style={{ backgroundColor: "#11224E", color: "#FFFFFF" }}>
                    {selected.length} selected
                </span>
                <Button
                    leftSection={<Send1 size={16} />}
                    disabled={!canSend}
                    onClick={() => setConfirmOpen(true)}
                >
                    Send to {selected.length} {selected.length === 1 ? "person" : "people"}
                </Button>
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
