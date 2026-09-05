"use client";

import { useState } from "react";
import useSWR from "swr";
import { Paper, Title, Text, Select, SegmentedControl, Textarea, Button, Stack, Badge, ScrollArea, Group } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { apiFetch } from "@/lib/portal";
import { ApiErrorState } from "@/components/ApiErrorState";

export interface BatchChangeRequest {
    id: string;
    subject: string;
    preferredSize: "solo" | "duo" | "squad";
    reason: string;
    status: "pending" | "approved" | "rejected";
    createdAt: string;
    fromSubject?: string | null;
    fromGrade?: string | null;
    toBundleName?: string | null;
}

interface CurrentBatch {
    id: string;
    name: string;
    subject: string;
    grade: string;
}

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

const STATUS_COLORS: Record<string, string> = {
    pending: "yellow",
    approved: "teal",
    rejected: "red",
};

export function BatchChangeRequestPanel({
    currentBatches,
    requests,
    token,
    onSubmitted,
}: {
    currentBatches: CurrentBatch[];
    requests: BatchChangeRequest[];
    token: string;
    onSubmitted: () => void;
}) {
    const [fromBatchId, setFromBatchId] = useState<string | null>(currentBatches[0]?.id || null);
    const [toBundleId, setToBundleId] = useState<string | null>(null);
    const [preferredSize, setPreferredSize] = useState<"solo" | "duo" | "squad">("solo");
    const [reason, setReason] = useState("");
    const [submitting, setSubmitting] = useState(false);

    // Same course-selection catalog the /course-selection page shows (already
    // scoped to the student's own grade server-side) — reused here so "what can
    // I switch to" always matches what's actually purchasable.
    const { mutate, error, data } = useSWR(token ? ["/student/course-selection/data", token] : null, swrFetcher);

    const bundleOptions = (data?.bundles || [])
        .filter((b: any) => !b.alreadyRequested)
        .map((b: any) => ({ value: b.id, label: `${b.name} - ${b.subjects.join(", ")} (${b.grades.join(", ")})` }));

    const fromOptions = currentBatches.map((b) => ({ value: b.id, label: `${b.subject} - ${b.grade} (${b.name})` }));

    const handleSubmit = async () => {
        if (!fromBatchId || !toBundleId || !reason.trim()) {
            notifications.show({ title: "Missing info", message: "Please select both courses and explain your reason.", color: "red" });
            return;
        }
        setSubmitting(true);
        try {
            const res = await apiFetch("/student/batch-change-requests", token, {
                method: "POST",
                body: JSON.stringify({ fromBatchId, toBundleId, preferredSize, reason }),
            });
            if (!res.success) throw new Error(res.error);
            notifications.show({ title: "Request submitted", message: "Our team will review your batch change request.", color: "teal" });
            setReason("");
            setToBundleId(null);
            onSubmitted();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSubmitting(false);
        }
    };

    if (error) {
        return (
            <div className="flex-1 w-full h-full min-h-[400px] flex items-center justify-center p-6">
                <ApiErrorState onRetry={() => mutate()} />
            </div>
        );
    }

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Paper withBorder p="lg" radius="lg">
                <Title order={4} mb="md">Request Batch Change</Title>
                <Stack gap="md">
                    <Select
                        label="Current Course (leaving)"
                        placeholder="Choose which course you want to leave"
                        data={fromOptions}
                        value={fromBatchId}
                        onChange={setFromBatchId}
                        disabled={fromOptions.length === 0}
                    />
                    <Select
                        label="Switch To"
                        placeholder="Choose the course you want instead"
                        data={bundleOptions}
                        value={toBundleId}
                        onChange={setToBundleId}
                        searchable
                        disabled={bundleOptions.length === 0}
                    />
                    <div>
                        <Text size="sm" fw={500} mb={6}>Preferred Batch Size</Text>
                        <SegmentedControl
                            fullWidth
                            value={preferredSize}
                            onChange={(v) => setPreferredSize(v as any)}
                            data={[
                                { label: "Solo", value: "solo" },
                                { label: "Duo", value: "duo" },
                                { label: "Squad", value: "squad" },
                            ]}
                        />
                    </div>
                    <Textarea
                        label="Reason for Request"
                        placeholder="Explain why you wish to change your batch..."
                        minRows={3}
                        value={reason}
                        onChange={(e) => setReason(e.currentTarget.value)}
                    />
                    <Button color="ocean" loading={submitting} onClick={handleSubmit} disabled={fromOptions.length === 0}>
                        Submit Request
                    </Button>
                    {fromOptions.length === 0 && (
                        <Text size="xs" c="dimmed">You need an active batch before requesting a change.</Text>
                    )}
                </Stack>
            </Paper>

            <Paper withBorder p="lg" radius="lg">
                <Title order={4} mb="md">Past Requests</Title>
                {requests.length === 0 ? (
                    <Text size="sm" c="dimmed">No batch change requests yet.</Text>
                ) : (
                    <ScrollArea.Autosize mah={360}>
                        <Stack gap="sm">
                            {requests.map((r) => (
                                <div key={r.id} className="p-3 rounded-lg border border-[var(--mantine-color-default-border)]">
                                    <Group justify="space-between" mb={4}>
                                        <Text size="sm" fw={600}>
                                            {r.fromSubject ? `${r.fromSubject} → ` : ""}{r.toBundleName || r.subject} - {r.preferredSize}
                                        </Text>
                                        <Badge size="sm" color={STATUS_COLORS[r.status]} variant="light">
                                            {r.status}
                                        </Badge>
                                    </Group>
                                    <Text size="xs" c="dimmed" mb={4}>
                                        Submitted {new Date(r.createdAt).toLocaleDateString()}
                                    </Text>
                                    <Text size="xs" fs="italic" c="dimmed" lineClamp={2}>
                                        &quot;{r.reason}&quot;
                                    </Text>
                                </div>
                            ))}
                        </Stack>
                    </ScrollArea.Autosize>
                )}
            </Paper>
        </div>
    );
}
