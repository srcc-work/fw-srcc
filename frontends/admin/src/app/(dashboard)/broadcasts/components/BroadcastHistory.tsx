"use client";

import { useScreen } from "@/hooks/useScreen";
import { } from "react";
import useSWR from "swr";
import { ManagementTable } from "@/components/ManagementTable";
import { Modal } from "@/components/ui/Modal";
import { Divider } from "@/components/ui/FormFields";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { shortId } from "@/lib/shortId";

interface BroadcastRecord {
    id: string;
    subject: string;
    messageTemplate: string;
    targetRole: string;
    recipientCount: number;
    channels: string[];
    actionUrl: string | null;
    createdAt: string;
    senderId: string;
    senderName: string;
}

const fetcher = ([url, token]: [string, string]) => apiFetch(url, token);

function Badge({ children, outline }: { children: React.ReactNode; outline?: boolean }) {
    return (
        <span
            className="inline-flex items-center text-xs font-medium rounded-full px-2 py-0.5"
            style={outline ? { border: "1px solid #CBD5E1", color: "#64748B" } : { backgroundColor: "#11224E", color: "#FFFFFF" }}
        >
            {children}
        </span>
    );
}

export function BroadcastHistory() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const { data, isLoading } = useSWR(token ? ["/admin/broadcasts", token] : null, fetcher);
    const broadcasts: BroadcastRecord[] = data?.broadcasts || [];
    const [preview, setPreview] = useScreen<BroadcastRecord | null>("broadcast", null, (id) => broadcasts.find((x) => x.id === id));

    return (
        <div className="flex flex-col gap-4">
            <ManagementTable
                rows={broadcasts}
                getId={(b) => b.id}
                getSearchText={(b) => `${b.subject} ${b.senderName}`}
                searchPlaceholder="Search past broadcasts..."
                emptyMessage={isLoading ? "Loading..." : "No broadcasts sent yet."}
                onRowClick={(b) => setPreview(b)}
                columns={[
                    { key: "subject", label: "Subject", render: (b) => <span className="text-sm font-medium">{b.subject}</span> },
                    { key: "role", label: "Role", render: (b) => <Badge>{b.targetRole}</Badge> },
                    { key: "count", label: "Recipients", render: (b) => <span className="text-sm">{b.recipientCount}</span> },
                    {
                        key: "channels", label: "Channels", render: (b) => (
                            <div className="flex items-center gap-1">
                                {b.channels.map((c) => <Badge key={c} outline>{c === "IN_APP" ? "In-app" : "Email"}</Badge>)}
                            </div>
                        ),
                    },
                    {
                        key: "sender", label: "Sent by", render: (b) => (
                            <div className="flex items-center gap-1.5 whitespace-nowrap">
                                <span className="text-sm text-slate-500 truncate">{b.senderName}</span>
                                <Badge outline>{shortId(b.senderId)}</Badge>
                            </div>
                        ),
                    },
                    { key: "when", label: "Sent", render: (b) => <span className="text-sm text-slate-500">{new Date(b.createdAt).toLocaleString()}</span> },
                ]}
            />

            <Modal opened={!!preview} onClose={() => setPreview(null)} title={preview?.subject || ""} size="560px">
                {preview && (
                    <div className="flex flex-col gap-3">
                        <div className="flex items-center gap-1.5">
                            <Badge>{preview.targetRole}</Badge>
                            <Badge outline>{preview.recipientCount} recipients</Badge>
                            {preview.channels.map((c) => <Badge key={c} outline>{c === "IN_APP" ? "In-app" : "Email"}</Badge>)}
                        </div>
                        <Divider />
                        <p className="text-sm whitespace-pre-wrap">{preview.messageTemplate}</p>
                        {preview.actionUrl && (
                            <p className="text-xs text-slate-500">Action link: {preview.actionUrl}</p>
                        )}
                        <p className="text-xs text-slate-500">Sent by {preview.senderName} [{shortId(preview.senderId)}] on {new Date(preview.createdAt).toLocaleString()}</p>
                    </div>
                )}
            </Modal>
        </div>
    );
}
