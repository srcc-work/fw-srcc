"use client";
import { Paper, Title, Text, Group, Center, Loader } from "@mantine/core";

export interface AvailabilityMatrixData {
    timeSlots: string[];
    matrix: { subject: string; counts: number[] }[];
}

function cellColor(count: number): string {
    if (count > 15) return "var(--mantine-color-ocean-9)";
    if (count >= 5) return "var(--mantine-color-ocean-5)";
    if (count > 0) return "var(--mantine-color-ocean-2)";
    return "var(--surface)";
}

function textColor(count: number): string {
    return count >= 5 ? "white" : "var(--text-primary)";
}

export function AvailabilityMatrix({
    data,
    loading,
}: {
    data?: AvailabilityMatrixData;
    loading: boolean;
}) {
    return (
        <Paper radius="lg" p="lg" style={{ border: "1px solid var(--border)" }}>
            <Group justify="space-between" mb="md">
                <Title order={4}>Subject × Time Slot Availability</Title>
                <Group gap="md">
                    <Group gap={6}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: "var(--mantine-color-ocean-9)", display: "inline-block" }} />
                        <Text size="xs" c="dimmed">High Traffic (&gt;15)</Text>
                    </Group>
                    <Group gap={6}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: "var(--mantine-color-ocean-5)", display: "inline-block" }} />
                        <Text size="xs" c="dimmed">Medium Traffic (5-15)</Text>
                    </Group>
                    <Group gap={6}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: "var(--mantine-color-ocean-2)", display: "inline-block" }} />
                        <Text size="xs" c="dimmed">Low Traffic (&lt;5)</Text>
                    </Group>
                </Group>
            </Group>

            {loading ? (
                <Center h={200}>
                    <Loader color="ocean" />
                </Center>
            ) : !data || data.matrix.length === 0 ? (
                <Center h={200}>
                    <Text c="dimmed" size="sm">
                        No approved batches with a set weekly schedule yet.
                    </Text>
                </Center>
            ) : (
                <div style={{ overflowX: "auto" }}>
                    <div
                        style={{
                            display: "grid",
                            gridTemplateColumns: `140px repeat(${data.timeSlots.length}, minmax(80px, 1fr))`,
                            gap: 6,
                            minWidth: 140 + data.timeSlots.length * 80,
                        }}
                    >
                        <div />
                        {data.timeSlots.map((slot) => (
                            <Text key={slot} size="xs" fw={600} ta="center" c="dimmed">
                                {slot}
                            </Text>
                        ))}
                        {data.matrix.map((row) => (
                            <div key={row.subject} style={{ display: "contents" }}>
                                <Text size="sm" fw={500} style={{ alignSelf: "center" }}>
                                    {row.subject}
                                </Text>
                                {row.counts.map((count, i) => (
                                    <div
                                        key={i}
                                        style={{
                                            borderRadius: 8,
                                            padding: "10px 4px",
                                            textAlign: "center",
                                            backgroundColor: cellColor(count),
                                            color: textColor(count),
                                        }}
                                    >
                                        <Text size="sm" fw={700} inherit>
                                            {count}
                                        </Text>
                                        <Text size="9px" inherit style={{ opacity: 0.85 }}>
                                            batches
                                        </Text>
                                    </div>
                                ))}
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </Paper>
    );
}
