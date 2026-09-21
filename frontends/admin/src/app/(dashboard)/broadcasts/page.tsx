"use client";

import { useState } from "react";
import { Megaphone1, Pencil1, Reload } from "@tailgrids/icons";
import { Tabs } from "@/components/ui/FormFields";
import { RecipientPicker, type TargetRole, type BroadcastFilters, type Recipient } from "./components/RecipientPicker";
import { ComposeForm } from "./components/ComposeForm";
import { BroadcastHistory } from "./components/BroadcastHistory";

export default function BroadcastsPage() {
    const [role, setRole] = useState<TargetRole>("STUDENT");
    const [filters, setFilters] = useState<BroadcastFilters>({});
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [recipients, setRecipients] = useState<Recipient[]>([]);
    const [tab, setTab] = useState("compose");

    return (
        <div className="w-full">
            <div className="flex-1 p-6 w-full max-w-[1400px] mx-auto">
                <Tabs
                    value={tab}
                    onChange={setTab}
                    className="mb-4"
                    items={[
                        { value: "compose", label: "Compose", icon: <Pencil1 size={14} /> },
                        { value: "history", label: "History", icon: <Reload size={14} /> },
                    ]}
                />

                {tab === "compose" && (
                    <div className="flex flex-col gap-6">
                        <RecipientPicker
                            role={role}
                            onRoleChange={setRole}
                            filters={filters}
                            onFiltersChange={setFilters}
                            selectedIds={selectedIds}
                            onSelectionChange={setSelectedIds}
                            onRecipientsChange={setRecipients}
                        />
                        <ComposeForm
                            role={role}
                            filters={filters}
                            recipients={recipients}
                            selectedIds={selectedIds}
                            onSent={() => setSelectedIds(new Set())}
                        />
                    </div>
                )}

                {tab === "history" && <BroadcastHistory />}
            </div>
        </div>
    );
}
