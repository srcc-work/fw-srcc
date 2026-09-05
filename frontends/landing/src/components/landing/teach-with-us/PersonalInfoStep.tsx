"use client";

import { TextInput, Select, Chip, Group, Title, Text } from "@mantine/core";
import { UseFormReturnType } from "@mantine/form";
import { GENDER_OPTIONS } from "@/theme/landingOptions";
import { StepShell } from "../StepShell";
import { TeachWithUsFormValues } from "./types";

export function PersonalInfoStep({
    form,
    degrees,
}: {
    form: UseFormReturnType<TeachWithUsFormValues>;
    degrees: string[];
}) {
    return (
        <StepShell>
            <div>
                <Title order={4}>Tell us about yourself</Title>
                <Text size="sm" c="dimmed">
                    We&apos;ll use this to review your application.
                </Text>
            </div>

            <TextInput
                label="Name"
                placeholder="Your full name"
                required
                {...form.getInputProps("fullName")}
            />

            <Group grow align="flex-start">
                <Select
                    label="Gender"
                    placeholder="Select"
                    data={GENDER_OPTIONS}
                    {...form.getInputProps("gender")}
                />
                <TextInput label="City" placeholder="e.g. Bengaluru" {...form.getInputProps("city")} />
            </Group>

            <Group grow>
                <TextInput
                    label="Contact"
                    placeholder="Phone number"
                    required
                    {...form.getInputProps("contact")}
                />
                <TextInput
                    label="Teaching Experience"
                    placeholder="e.g. 3 years"
                    {...form.getInputProps("teachingExperience")}
                />
            </Group>

            <div>
                <Text size="sm" fw={500} mb={4}>
                    Qualification
                </Text>
                <Text size="xs" c="dimmed" mb="sm">
                    Select every degree you hold.
                </Text>
                <Chip.Group
                    multiple
                    value={form.values.qualification}
                    onChange={(value) => form.setFieldValue("qualification", value)}
                >
                    <Group gap="xs">
                        {degrees.map((d) => (
                            <Chip key={d} value={d} color="ocean" radius="md">
                                {d}
                            </Chip>
                        ))}
                    </Group>
                </Chip.Group>
            </div>
        </StepShell>
    );
}
