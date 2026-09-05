"use client";

import { Chip, Group, Switch, Title, Text } from "@mantine/core";
import { UseFormReturnType } from "@mantine/form";
import { StepShell } from "../StepShell";
import { TeachWithUsFormValues } from "./types";

export function AvailabilityStep({
    form,
    timeSlots,
}: {
    form: UseFormReturnType<TeachWithUsFormValues>;
    timeSlots: string[];
}) {
    return (
        <StepShell>
            <div>
                <Title order={4}>Your availability</Title>
                <Text size="sm" c="dimmed">
                    When could you typically teach a live class?
                </Text>
            </div>

            <Switch
                label="Available for flexible work hours?"
                {...form.getInputProps("flexibleHours", { type: "checkbox" })}
            />

            <div>
                <Text size="sm" fw={500} mb={6}>
                    Preferred time slots
                </Text>
                <Chip.Group
                    multiple
                    value={form.values.preferredTimeSlots}
                    onChange={(value) => form.setFieldValue("preferredTimeSlots", value)}
                >
                    <Group gap="xs">
                        {timeSlots.map((s) => (
                            <Chip key={s} value={s} color="ocean" radius="md">
                                {s}
                            </Chip>
                        ))}
                    </Group>
                </Chip.Group>
            </div>
        </StepShell>
    );
}
