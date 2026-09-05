"use client";

import { TextInput, Chip, Textarea, Group, Title, Text } from "@mantine/core";
import { UseFormReturnType } from "@mantine/form";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { StepShell } from "../StepShell";
import { TeachWithUsFormValues } from "./types";

function ChipField({
    label,
    value,
    onChange,
    options,
}: {
    label: string;
    value: string[];
    onChange: (v: string[]) => void;
    options: string[];
}) {
    return (
        <div>
            <Text size="sm" fw={500} mb={6}>
                {label}
            </Text>
            <Chip.Group multiple value={value} onChange={onChange}>
                <Group gap="xs">
                    {options.map((o) => (
                        <Chip key={o} value={o} color="ocean" radius="md" size="sm">
                            {o}
                        </Chip>
                    ))}
                </Group>
            </Chip.Group>
        </div>
    );
}

export function ContactStep({
    form,
    boards,
    languages,
    mediums,
    onCaptchaChange,
    turnstileRef,
}: {
    form: UseFormReturnType<TeachWithUsFormValues>;
    boards: string[];
    languages: string[];
    mediums: string[];
    onCaptchaChange: (token: string | null) => void;
    turnstileRef: React.RefObject<TurnstileInstance | null>;
}) {
    const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
    return (
        <StepShell>
            <div>
                <Title order={4}>Boards, language &amp; contact</Title>
                <Text size="sm" c="dimmed">
                    Last step - how we&apos;ll reach you and where you teach best.
                </Text>
            </div>

            <ChipField
                label="Boards"
                value={form.values.boards}
                onChange={(v) => form.setFieldValue("boards", v)}
                options={boards}
            />
            <ChipField
                label="Medium of instruction"
                value={form.values.medium}
                onChange={(v) => form.setFieldValue("medium", v)}
                options={mediums}
            />
            <ChipField
                label="Languages you can teach in"
                value={form.values.language}
                onChange={(v) => form.setFieldValue("language", v)}
                options={languages}
            />

            <Textarea
                label="Address"
                placeholder="Your address"
                autosize
                minRows={2}
                {...form.getInputProps("address")}
            />
            <TextInput
                label="Email"
                placeholder="you@example.com"
                required
                {...form.getInputProps("email")}
            />
            {siteKey && (
                <Turnstile
                    ref={turnstileRef}
                    siteKey={siteKey}
                    onSuccess={(token) => onCaptchaChange(token)}
                    onExpire={() => onCaptchaChange(null)}
                    onError={() => onCaptchaChange(null)}
                />
            )}
        </StepShell>
    );
}
