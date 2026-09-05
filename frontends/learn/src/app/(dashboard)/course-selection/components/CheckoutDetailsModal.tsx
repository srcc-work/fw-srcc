"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { Modal, Select, TextInput, Stack, Group, Button, Text, Badge, Divider, Progress, useMantineColorScheme } from "@mantine/core";
import { IconCalendarClock, IconUserCheck } from "@tabler/icons-react";
import { apiFetch } from "@/lib/portal";
import { useOptionNames } from "@/hooks/useOptionNames";
import { colors, radii } from "@/theme/tokens";
import { trackPixelEvent } from "@/lib/pixel";

const INDIAN_PHONE_REGEX = /^(\+91)?[6-9]\d{9}$/;
const isValidIndianPhone = (v: string) => INDIAN_PHONE_REGEX.test(v.replace(/[\s-]/g, ""));

export interface CheckoutBundleStep {
    bundleId: string;
    name: string;
    subjects: string[];
    grade: string;
    size: string;
    price: number;
}

export interface ConfirmedProfile {
    officialName: string;
    officialPhone: string;
    gender: string;
    city: string;
    parentName: string;
    parentPhone: string;
}

// One modal step per bundle in the cart — before money moves, the student
// confirms when they'd like classes for THAT bundle and that the profile
// details admin will see are still correct. Only once every step is
// confirmed does onConfirm fire, handing back a per-bundle time slot map
// plus the (possibly edited) profile, both of which the backend only
// actually persists once payment succeeds — see checkoutSessions.profileJson.
export function CheckoutDetailsModal({
    opened,
    onClose,
    steps,
    token,
    onConfirm,
    submitting,
}: {
    opened: boolean;
    onClose: () => void;
    steps: CheckoutBundleStep[];
    token: string;
    onConfirm: (timeSlots: Record<string, string>, profile: ConfirmedProfile) => void;
    submitting: boolean;
}) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const { names: TIME_SLOTS } = useOptionNames("timeSlot");

    const [stepIndex, setStepIndex] = useState(0);
    const [timeSlots, setTimeSlots] = useState<Record<string, string>>({});
    const [profile, setProfile] = useState<ConfirmedProfile>({
        officialName: "", officialPhone: "", gender: "", city: "", parentName: "", parentPhone: "",
    });
    const [phoneError, setPhoneError] = useState<string | null>(null);
    const [parentPhoneError, setParentPhoneError] = useState<string | null>(null);

    const { data: prefsData } = useSWR(
        opened && token ? ["/student/preferences", token] : null,
        ([url, tok]: [string, string]) => apiFetch(url, tok),
    );

    // Reset to the first step and reload the profile snapshot every time this
    // wizard is (re)opened, rather than continuing from wherever it was left
    // (or from stale data) on a previous, possibly-abandoned checkout attempt.
    useEffect(() => {
        if (!opened) return;
        setStepIndex(0);
    }, [opened]);

    // Fires once per real open, not per re-render while open — this is the
    // last screen before payment, so it's the funnel-drop signal for anyone
    // who opens checkout but never completes the Razorpay redirect.
    useEffect(() => {
        if (!opened || steps.length === 0) return;
        trackPixelEvent("InitiateCheckout", {
            value: steps.reduce((sum, s) => sum + (s.price || 0), 0),
            currency: "INR",
            content_ids: steps.map((s) => s.bundleId),
            content_type: "product",
            num_items: steps.length,
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [opened]);

    useEffect(() => {
        if (!prefsData?.preference) return;
        const p = prefsData.preference;
        setProfile({
            officialName: p.officialName || "",
            officialPhone: p.officialPhone || "",
            gender: p.gender || "",
            city: p.city || "",
            parentName: p.parentName || "",
            parentPhone: p.parentPhone || "",
        });
    }, [prefsData]);

    if (!opened || steps.length === 0) return null;

    const step = steps[stepIndex];
    const isLastStep = stepIndex === steps.length - 1;
    const currentSlot = timeSlots[step.bundleId] || "";

    const validatePhones = () => {
        let ok = true;
        if (profile.officialPhone.trim() && !isValidIndianPhone(profile.officialPhone)) {
            setPhoneError("Enter a valid 10-digit mobile number.");
            ok = false;
        } else {
            setPhoneError(null);
        }
        if (profile.parentPhone.trim() && !isValidIndianPhone(profile.parentPhone)) {
            setParentPhoneError("Enter a valid 10-digit mobile number.");
            ok = false;
        } else {
            setParentPhoneError(null);
        }
        return ok;
    };

    const handleNext = () => {
        if (!currentSlot) return;
        if (!validatePhones()) return;
        if (isLastStep) {
            onConfirm(timeSlots, profile);
        } else {
            setStepIndex((i) => i + 1);
        }
    };

    return (
        <Modal
            opened={opened}
            onClose={submitting ? () => {} : onClose}
            withCloseButton={!submitting}
            closeOnClickOutside={!submitting}
            closeOnEscape={!submitting}
            title={
                <Group gap={8}>
                    <IconCalendarClock size={18} className="text-[var(--primary)]" />
                    <Text fw={700} style={{ color: c.textPrimary }}>
                        Before you pay — {step.name}
                    </Text>
                </Group>
            }
            size="lg"
            radius={radii.xl}
            centered
            styles={{
                content: { backgroundColor: c.surfaceCard, borderColor: c.border, borderWidth: 1, borderStyle: "solid" },
                header: { backgroundColor: c.surfaceCard, borderBottom: `1px solid ${c.border}` },
            }}
        >
            <Stack gap="md">
                {steps.length > 1 && (
                    <div>
                        <Group justify="space-between" mb={4}>
                            <Text size="xs" c="dimmed">Step {stepIndex + 1} of {steps.length}</Text>
                            <Group gap={6}>
                                {step.subjects.map((s) => (
                                    <Badge key={s} size="xs" variant="light" color="ocean">{s}</Badge>
                                ))}
                            </Group>
                        </Group>
                        <Progress value={((stepIndex + 1) / steps.length) * 100} size="sm" radius="xl" color="ocean" />
                    </div>
                )}

                <Text size="sm" c="dimmed">
                    {step.grade} · {step.size} · ₹{step.price}/mo
                </Text>

                <Divider label="When would you like classes?" labelPosition="left" />
                <Select
                    label="Preferred time slot"
                    placeholder="Select a slot"
                    data={TIME_SLOTS}
                    value={currentSlot}
                    onChange={(v) => setTimeSlots((prev) => ({ ...prev, [step.bundleId]: v || "" }))}
                    required
                />

                <Divider
                    label={
                        <Group gap={6}>
                            <IconUserCheck size={14} />
                            <span>Confirm your details are correct</span>
                        </Group>
                    }
                    labelPosition="left"
                />
                <Group grow>
                    <TextInput
                        label="Your name"
                        value={profile.officialName}
                        onChange={(e) => setProfile({ ...profile, officialName: e.currentTarget.value })}
                    />
                    <TextInput
                        label="Your phone"
                        value={profile.officialPhone}
                        error={phoneError}
                        onChange={(e) => setProfile({ ...profile, officialPhone: e.currentTarget.value })}
                    />
                </Group>
                <Group grow>
                    <TextInput
                        label="Gender"
                        value={profile.gender}
                        onChange={(e) => setProfile({ ...profile, gender: e.currentTarget.value })}
                    />
                    <TextInput
                        label="City"
                        value={profile.city}
                        onChange={(e) => setProfile({ ...profile, city: e.currentTarget.value })}
                    />
                </Group>
                <Group grow>
                    <TextInput
                        label="Parent name"
                        value={profile.parentName}
                        onChange={(e) => setProfile({ ...profile, parentName: e.currentTarget.value })}
                    />
                    <TextInput
                        label="Parent phone"
                        value={profile.parentPhone}
                        error={parentPhoneError}
                        onChange={(e) => setProfile({ ...profile, parentPhone: e.currentTarget.value })}
                    />
                </Group>

                <Group justify="space-between" mt="sm">
                    {stepIndex > 0 ? (
                        <Button variant="subtle" color="gray" onClick={() => setStepIndex((i) => i - 1)} disabled={submitting}>
                            Back
                        </Button>
                    ) : (
                        <Button variant="subtle" color="gray" onClick={onClose} disabled={submitting}>
                            Cancel
                        </Button>
                    )}
                    <Button color="ocean" onClick={handleNext} disabled={!currentSlot} loading={submitting}>
                        {isLastStep ? "Confirm & Continue to Payment" : "Next"}
                    </Button>
                </Group>
            </Stack>
        </Modal>
    );
}
