"use client";

import {
    Modal,
    Stack,
    Group,
    Text,
    Button,
    useMantineColorScheme,
    type ModalProps,
} from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { colors, typography } from "@/theme/tokens";

export interface ConfirmModalProps extends Omit<
    ModalProps,
    "children" | "title"
> {
    title?: string;
    message: string;
    children?: React.ReactNode;
    confirmLabel?: string;
    cancelLabel?: string;
    onConfirm: () => void;
    onCancel?: () => void;
    loading?: boolean;
    danger?: boolean;
}

/**
 * Reusable destructive-action confirmation dialog.
 * Shows a warning icon, a message, and confirm/cancel actions.
 */
export function ConfirmModal({
    title = "Confirm Action",
    message,
    children,
    confirmLabel = "Confirm",
    cancelLabel = "Cancel",
    onConfirm,
    onCancel,
    loading = false,
    danger = true,
    onClose,
    ...props
}: ConfirmModalProps) {
    const handleCancel = () => {
        onCancel?.();
        onClose?.();
    };

    // `colors.*` is a static light-mode palette with a `colors.dark`
    // parallel — reading it directly (as this did before) left the icon
    // chip/title/message light-colored regardless of theme.
    const { colorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";

    return (
        <Modal
            title={null}
            centered
            size="sm"
            radius="lg"
            onClose={onClose}
            {...props}
        >
            <Stack gap="lg" p={4}>
                <Group gap="md" align="flex-start">
                    <div
                        style={{
                            padding: "10px",
                            borderRadius: "10px",
                            backgroundColor: danger
                                ? (isDark ? "rgba(225, 29, 72, 0.18)" : "#FFE4E6")
                                : (isDark ? "rgba(56, 189, 248, 0.15)" : "#E0F2FE"),
                            color: danger ? colors.danger : (isDark ? colors.dark.primary : colors.primary),
                            flexShrink: 0,
                        }}
                    >
                        <IconAlertTriangle size={20} />
                    </div>
                    <Stack gap={4}>
                        <Text
                            fw={typography.weights.semibold}
                            style={{ color: isDark ? colors.dark.textPrimary : colors.textPrimary }}
                        >
                            {title}
                        </Text>
                        <Text size="sm" style={{ color: isDark ? colors.dark.textMuted : colors.textMuted }}>
                            {message}
                        </Text>
                        {children}
                    </Stack>
                </Group>

                <Group justify="flex-end" gap="sm">
                    <Button
                        variant="light"
                        color="gray"
                        onClick={handleCancel}
                        disabled={loading}
                    >
                        {cancelLabel}
                    </Button>
                    <Button
                        color={danger ? "red" : "ocean"}
                        loading={loading}
                        onClick={onConfirm}
                    >
                        {confirmLabel}
                    </Button>
                </Group>
            </Stack>
        </Modal>
    );
}
