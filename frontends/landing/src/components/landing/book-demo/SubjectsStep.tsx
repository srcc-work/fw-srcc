"use client";

import { Chip, Group, Select, Title, Text } from "@mantine/core";
import { UseFormReturnType } from "@mantine/form";
import { StepShell } from "../StepShell";
import { BookDemoFormValues } from "./types";

/**
 * Subject picking as a chip grid instead of a MultiSelect dropdown — every
 * option is visible at once, which reads better for a short, known list and
 * feels more like a deliberate choice than scrolling a closed dropdown.
 */
export function SubjectsStep({
    form,
    subjects,
    boards,
    timeSlots,
}: {
    form: UseFormReturnType<BookDemoFormValues>;
    subjects: string[];
    boards: string[];
    timeSlots: string[];
}) {
    return (
        <StepShell>
            <div>
                <Title order={4}>What should we teach?</Title>
                <Text size="sm" c="dimmed">
                    Pick one or more subjects - you can always adjust this later.
                </Text>
            </div>

            <Chip.Group
                multiple
                value={form.values.subjects}
                onChange={(value) => form.setFieldValue("subjects", value)}
            >
                <Group gap="xs">
                    {subjects.map((s) => (
                        <Chip key={s} value={s} color="ocean" radius="md">
                            {s}
                        </Chip>
                    ))}
                </Group>
            </Chip.Group>
            {form.errors.subjects && (
                <Text size="xs" c="red">
                    {form.errors.subjects}
                </Text>
            )}

            <Group grow mt="sm">
                <Select
                    label="Board"
                    placeholder="Select board"
                    data={boards}
                    {...form.getInputProps("boardPreferred")}
                />
                <Select
                    label="Time slot for Demo"
                    placeholder="Select a slot"
                    data={timeSlots}
                    {...form.getInputProps("demoTimeSlot")}
                />
            </Group>
        </StepShell>
    );
}
