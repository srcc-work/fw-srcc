"use client";

import { Chip, Group, Title, Text } from "@mantine/core";
import { UseFormReturnType } from "@mantine/form";
import { StepShell } from "../StepShell";
import { TeachWithUsFormValues } from "./types";

export function SubjectsStep({
    form,
    subjects,
    gradeRanges,
}: {
    form: UseFormReturnType<TeachWithUsFormValues>;
    subjects: string[];
    gradeRanges: string[];
}) {
    return (
        <StepShell>
            <div>
                <Title order={4}>What can you teach?</Title>
                <Text size="sm" c="dimmed">
                    Pick every subject you&apos;re comfortable teaching.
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

            <div>
                <Title order={5} mb={4}>
                    Grade ranges
                </Title>
                <Text size="sm" c="dimmed" mb="sm">
                    Select every grade band you have experience teaching.
                </Text>
                <Chip.Group
                    multiple
                    value={form.values.gradeRange}
                    onChange={(value) => form.setFieldValue("gradeRange", value)}
                >
                    <Group gap="xs">
                        {gradeRanges.map((g) => (
                            <Chip key={g} value={g} color="ocean" radius="md">
                                {g}
                            </Chip>
                        ))}
                    </Group>
                </Chip.Group>
            </div>
        </StepShell>
    );
}
