"use client";

import { AlertDialog as TgAlertDialog } from "@/components/tailgrids/core/alert-dialog";
import { colors, typography } from "@/theme/tokens";
import { Button } from "@/components/ui/Button";

export interface ConfirmModalProps {
    opened: boolean;
    onClose: () => void;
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
 * Real TailGrid AlertDialog (react-aria-components, role="alertdialog") for
 * destructive-action confirmation. Keeps the old prop API.
 */
export function ConfirmModal({
    opened,
    onClose,
    title = "Confirm Action",
    message,
    children,
    confirmLabel = "Confirm",
    cancelLabel = "Cancel",
    onConfirm,
    onCancel,
    loading = false,
    danger = true,
}: ConfirmModalProps) {
    const handleCancel = () => {
        onCancel?.();
        onClose();
    };

    return (
        <TgAlertDialog isOpen={opened} onOpenChange={(next) => { if (!next) onClose(); }}>
            <div className="flex flex-col gap-5">
                <div className="flex items-start gap-3">
                    <div
                        className="shrink-0 rounded-[10px] p-2.5 text-white"
                        style={{ backgroundColor: danger ? colors.danger : colors.primary }}
                    >
                        <WarningIcon />
                    </div>
                    <div className="flex flex-col gap-1 min-w-0">
                        <span className="font-semibold text-title-50" style={{ fontWeight: typography.weights.semibold }}>
                            {title}
                        </span>
                        <span className="text-sm text-text-100">{message}</span>
                        {children}
                    </div>
                </div>

                <div className="flex items-center justify-end gap-2.5">
                    <Button variant="default" onClick={handleCancel} disabled={loading}>
                        {cancelLabel}
                    </Button>
                    <Button color={danger ? "red" : "primary"} loading={loading} onClick={onConfirm}>
                        {confirmLabel}
                    </Button>
                </div>
            </div>
        </TgAlertDialog>
    );
}

function WarningIcon() {
    return (
        <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <path d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );
}
