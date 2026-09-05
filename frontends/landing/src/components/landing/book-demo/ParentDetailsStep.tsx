"use client";

import { TextInput, Group, Title, Text } from "@mantine/core";
import { UseFormReturnType } from "@mantine/form";
import { StepShell } from "../StepShell";
import { BookDemoFormValues } from "./types";

export function ParentDetailsStep({
    form,
}: {
    form: UseFormReturnType<BookDemoFormValues>;
}) {
    return (
        <StepShell>
            <div>
                <Title order={4}>Parent / guardian details</Title>
                <Text size="sm" c="dimmed">
                    We&apos;ll use this to confirm the demo slot and share progress updates.
                </Text>
            </div>

            <Group grow>
                <TextInput
                    label="Parent Name"
                    placeholder="Parent's full name"
                    required
                    {...form.getInputProps("parentName")}
                />
                <TextInput
                    label="Parent Contact No."
                    placeholder="Phone number"
                    required
                    {...form.getInputProps("parentPhone")}
                />
            </Group>
        </StepShell>
    );
}
