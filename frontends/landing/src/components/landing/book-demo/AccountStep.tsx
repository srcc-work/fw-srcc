"use client";

import { TextInput, PasswordInput, Title, Text } from "@mantine/core";
import { UseFormReturnType } from "@mantine/form";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { StepShell } from "../StepShell";
import { BookDemoFormValues } from "./types";

export function AccountStep({
    form,
    onCaptchaChange,
    turnstileRef,
}: {
    form: UseFormReturnType<BookDemoFormValues>;
    onCaptchaChange: (token: string | null) => void;
    turnstileRef: React.RefObject<TurnstileInstance | null>;
}) {
    const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
    return (
        <StepShell>
            <div>
                <Title order={4}>Create your account</Title>
                <Text size="sm" c="dimmed">
                    You&apos;ll use this to sign in and track your demo.
                </Text>
            </div>

            <TextInput
                label="Email"
                placeholder="you@example.com"
                required
                {...form.getInputProps("email")}
            />
            <PasswordInput
                label="Create password"
                placeholder="At least 6 characters"
                required
                {...form.getInputProps("password")}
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
