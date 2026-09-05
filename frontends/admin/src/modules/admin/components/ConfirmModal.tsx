"use client";

import { Modal, Stack, Group, Text, Button, useMantineColorScheme } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { colors } from "@/theme/tokens";

interface ConfirmModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title?: string;
    message: string;
    confirmLabel?: string;
    loading?: boolean;
}

export default function ConfirmModal({
    isOpen,
    onClose,
    onConfirm,
    title = "Confirm Action",
    message,
    confirmLabel = "Confirm",
    loading = false,
}: ConfirmModalProps) {
    const { colorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    const c = isDark ? colors.dark : colors;
    return (
        <Modal
            opened={isOpen}
            onClose={onClose}
            title={null}
            centered
            size="sm"
            radius="lg"
        >
            <Stack gap="lg" p={4}>
                <Group gap="md" align="flex-start">
                    <div
                        style={{
                            padding: 10,
                            borderRadius: 10,
                            backgroundColor: isDark ? "rgba(225, 29, 72, 0.18)" : "#FFE4E6",
                            color: colors.danger,
                            flexShrink: 0,
                        }}
                    >
                        <IconAlertTriangle size={20} />
                    </div>
                    <Stack gap={4}>
                        <Text fw={600} style={{ color: c.textPrimary }}>
                            {title}
                        </Text>
                        <Text size="sm" style={{ color: c.textMuted }}>
                            {message}
                        </Text>
                    </Stack>
                </Group>
                <Group justify="flex-end" gap="sm">
                    <Button
                        variant="light"
                        color="gray"
                        onClick={onClose}
                        disabled={loading}
                    >
                        Cancel
                    </Button>
                    <Button color="red" loading={loading} onClick={onConfirm}>
                        {confirmLabel}
                    </Button>
                </Group>
            </Stack>
        </Modal>
    );
}
