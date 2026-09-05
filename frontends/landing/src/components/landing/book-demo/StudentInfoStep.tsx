"use client";

import { TextInput, Select, Group, Title, Text } from "@mantine/core";
import { UseFormReturnType } from "@mantine/form";
import { GENDER_OPTIONS } from "@/theme/landingOptions";
import { StepShell } from "../StepShell";
import { BookDemoFormValues } from "./types";

export function StudentInfoStep({
    form,
    grades,
}: {
    form: UseFormReturnType<BookDemoFormValues>;
    grades: string[];
}) {
    return (
        <StepShell>
            <div>
                <Title order={4}>Tell us about the student</Title>
                <Text size="sm" c="dimmed">
                    A few basics so we can match the right teacher and pace.
                </Text>
            </div>

            <TextInput
                label="Name"
                placeholder="Student's full name"
                required
                {...form.getInputProps("fullName")}
            />

            <Group grow>
                <Select
                    label="Gender"
                    placeholder="Select"
                    data={GENDER_OPTIONS}
                    {...form.getInputProps("gender")}
                />
                <Select
                    label="Class"
                    placeholder="Select grade"
                    data={grades}
                    required
                    {...form.getInputProps("grade")}
                />
            </Group>

            <Group grow>
                <TextInput label="City" placeholder="e.g. Mumbai" {...form.getInputProps("city")} />
                <TextInput
                    label="Student contact (optional)"
                    placeholder="Phone number"
                    {...form.getInputProps("studentContact")}
                />
            </Group>
        </StepShell>
    );
}
