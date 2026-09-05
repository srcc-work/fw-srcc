"use client";

import { useState } from "react";
import { Tabs, Stack } from "@mantine/core";
import { IconSpeakerphone, IconPencil, IconHistory } from "@tabler/icons-react";
import { PageShell } from "@/components/PageShell";
import { RecipientPicker, type TargetRole, type BroadcastFilters, type Recipient } from "./components/RecipientPicker";
import { ComposeForm } from "./components/ComposeForm";
import { BroadcastHistory } from "./components/BroadcastHistory";

export default function BroadcastsPage() {
    const [role, setRole] = useState<TargetRole>("STUDENT");
    const [filters, setFilters] = useState<BroadcastFilters>({});
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [recipients, setRecipients] = useState<Recipient[]>([]);
    const [tab, setTab] = useState<string | null>("compose");

    return (
        <PageShell title="Broadcasts" icon={<IconSpeakerphone size={20} />}>
            <div className="flex-1 p-6 w-full max-w-[1400px] mx-auto">
                <Tabs value={tab} onChange={setTab}>
                    <Tabs.List mb="md">
                        <Tabs.Tab value="compose" leftSection={<IconPencil size={14} />}>Compose</Tabs.Tab>
                        <Tabs.Tab value="history" leftSection={<IconHistory size={14} />}>History</Tabs.Tab>
                    </Tabs.List>

                    <Tabs.Panel value="compose">
                        <Stack gap="xl">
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
                        </Stack>
                    </Tabs.Panel>

                    <Tabs.Panel value="history">
                        <BroadcastHistory />
                    </Tabs.Panel>
                </Tabs>
            </div>
        </PageShell>
    );
}
